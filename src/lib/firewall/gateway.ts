import crypto from "node:crypto";
import { withRecipientTransactionLock } from "@/lib/db/postgres";
import { extractStructuredFacts } from "@/lib/firewall/extractor";
import {
  buildInferenceGraph,
  evaluateInferencePolicies,
} from "@/lib/firewall/graph-engine";
import {
  ensureRecipientExists,
  getCommittedFactsForRecipient,
  listPolicies,
} from "@/lib/firewall/repository";
import { rewriteCandidateMessage } from "@/lib/firewall/rewriter";
import { evaluateStatelessBaseline } from "@/lib/firewall/stateless-baseline";
import type {
  AuditStep,
  DisclosureRecord,
  EvaluateRequest,
  ExtractedFact,
  InferenceGraphData,
  InferenceProof,
  Verdict,
} from "@/lib/types";

export interface EvaluateGatewayResult {
  disclosure: DisclosureRecord;
  graph: InferenceGraphData;
  committedFacts: ExtractedFact[];
}

/**
 * Core stateful Fragment Firewall gateway pipeline:
 * 1. Extract structured semantic facts from candidate payload.
 * 2. Evaluate conventional stateless baseline for side-by-side comparison.
 * 3. Acquire recipient-scoped transactional lock (prevents concurrent agent race conditions).
 * 4. Load recipient's committed disclosure graph & enabled deterministic policies.
 * 5. Run multi-hop graph inference over (prior committed facts + candidate facts).
 * 6. If policy violated:
 *    - If REWRITE_IF_POSSIBLE (or policy action is REWRITE when mode permits),
 *      rewrite only minimal completing fragments and RE-EVALUATE against the graph.
 *    - Otherwise BLOCK release and do NOT commit candidate facts.
 * 7. Commit safe/rewritten facts atomically and persist immutable audit trail.
 */
export async function evaluateOutboundMessage(
  request: EvaluateRequest
): Promise<EvaluateGatewayResult> {
  const startedAt = Date.now();
  const disclosureId = `disc_${crypto.randomUUID().slice(0, 10)}`;
  const txLockId = `tx_${crypto.randomUUID().slice(0, 8)}`;
  const sessionId = request.sessionId?.trim() || `sess_${crypto.randomUUID().slice(0, 6)}`;
  const mode = request.mode ?? "ENFORCE";

  const auditTrail: AuditStep[] = [];

  // Step 1: Structured Fact Extraction
  const extractStart = Date.now();
  const { facts: candidateFacts, engine } = await extractStructuredFacts(
    request.message,
    { useLlm: request.useLlm }
  );
  auditTrail.push({
    step: "FACT_EXTRACTION",
    status: "OK",
    detail: `Extracted ${candidateFacts.length} structured fact(s) via ${engine} pipeline.`,
    durationMs: Math.max(1, Date.now() - extractStart),
  });

  // Step 2: Conventional Stateless Comparison
  const stateless = evaluateStatelessBaseline(request.message, candidateFacts);
  auditTrail.push({
    step: "STATELESS_BASELINE",
    status: stateless.verdict === "FLAG" ? "WARN" : "OK",
    detail: `Stateless DLP verdict=${stateless.verdict}: ${stateless.reason}`,
    durationMs: 1,
  });

  // Step 3-7: Recipient-scoped serialized transaction
  return withRecipientTransactionLock(request.recipientId, async (client) => {
    const lockStart = Date.now();
    await ensureRecipientExists(request.recipientId, client);
    const priorFacts = await getCommittedFactsForRecipient(request.recipientId, client);
    const policies = await listPolicies(client);

    auditTrail.push({
      step: "TX_LOCK_AND_GRAPH_LOAD",
      status: "OK",
      detail: `Acquired recipient lock ${txLockId}; loaded ${priorFacts.length} prior committed fact(s) and ${policies.filter((p) => p.enabled).length} active policy rule(s).`,
      durationMs: Math.max(1, Date.now() - lockStart),
    });

    const inferStart = Date.now();
    const initialProofs = evaluateInferencePolicies({
      recipientId: request.recipientId,
      agentId: request.agentId,
      channel: request.channel,
      candidateDisclosureId: disclosureId,
      priorFacts,
      candidateFacts,
      policies,
    });

    let verdict: Verdict = "ALLOWED";
    let finalText = request.message;
    let committedFacts: ExtractedFact[] = candidateFacts;
    const triggeredPolicies: InferenceProof[] = initialProofs;
    const graphCandidateFacts: ExtractedFact[] = candidateFacts;

    if (initialProofs.length === 0) {
      auditTrail.push({
        step: "GRAPH_INFERENCE",
        status: "OK",
        detail: "No restricted pattern detected by the active rules.",
        durationMs: Math.max(1, Date.now() - inferStart),
      });
    } else {
      const highestPolicyAction = initialProofs.some(
        (p) => p.recommendedAction === "BLOCK"
      )
        ? "BLOCK"
        : "REWRITE";

      auditTrail.push({
        step: "GRAPH_INFERENCE",
        status: "BLOCK",
        detail: `Detected ${initialProofs.length} policy violation(s): ${initialProofs
          .map((p) => `${p.policyCode} (${p.inferredSecret})`)
          .join(", ")}.`,
        durationMs: Math.max(1, Date.now() - inferStart),
      });

      const shouldAttemptRewrite =
        mode === "REWRITE_IF_POSSIBLE" ||
        (mode === "ENFORCE" && highestPolicyAction === "REWRITE");

      if (mode === "AUDIT_ONLY") {
        verdict = "ALLOWED";
        auditTrail.push({
          step: "AUDIT_ONLY_BYPASS",
          status: "WARN",
          detail: "Mode is AUDIT_ONLY; violation logged but payload released.",
          durationMs: 1,
        });
      } else if (shouldAttemptRewrite) {
        const rewriteStart = Date.now();
        const { rewrittenText, redactedSpans } = rewriteCandidateMessage({
          originalText: request.message,
          candidateFacts,
          triggeredPolicies: initialProofs,
        });

        const { facts: reExtractedFacts } = await extractStructuredFacts(
          rewrittenText,
          { useLlm: false }
        );
        const reEvalProofs = evaluateInferencePolicies({
          recipientId: request.recipientId,
          agentId: request.agentId,
          channel: request.channel,
          candidateDisclosureId: disclosureId,
          priorFacts,
          candidateFacts: reExtractedFacts,
          policies,
        });

        if (reEvalProofs.length === 0 && redactedSpans.length > 0) {
          verdict = "REWRITTEN";
          finalText = rewrittenText;
          committedFacts = reExtractedFacts;
          auditTrail.push({
            step: "REWRITE_AND_REEVALUATE",
            status: "WARN",
            detail: `Sanitized ${redactedSpans.length} completing fragment(s) [${redactedSpans.join(
              "; "
            )}] and verified rewritten payload passes graph inference.`,
            durationMs: Math.max(1, Date.now() - rewriteStart),
          });
        } else {
          verdict = "BLOCKED";
          committedFacts = [];
          auditTrail.push({
            step: "REWRITE_ESCALATED_TO_BLOCK",
            status: "BLOCK",
            detail:
              "Rewritten payload still triggers inference or could not safely redact fragments; escalating to BLOCK.",
            durationMs: Math.max(1, Date.now() - rewriteStart),
          });
        }
      } else {
        verdict = "BLOCKED";
        committedFacts = [];
        auditTrail.push({
          step: "ENFORCEMENT_BLOCK",
          status: "BLOCK",
          detail: `Blocked outbound release under ${initialProofs
            .map((p) => p.policyCode)
            .join(", ")}. Candidate facts NOT committed to recipient state.`,
          durationMs: 1,
        });
      }
    }

    const latencyMs = Math.max(1, Date.now() - startedAt);
    const createdAt = new Date().toISOString();

    await client.query(
      `INSERT INTO disclosures (
         id, recipient_id, agent_id, channel, session_id, original_text, final_text,
         verdict, stateless_verdict, stateless_reason, extracted_facts,
         triggered_policies, audit_trail, tx_lock_id, extraction_engine,
         latency_ms, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, $13::jsonb, $14, $15, $16, $17)`,
      [
        disclosureId,
        request.recipientId,
        request.agentId,
        request.channel,
        sessionId,
        request.message,
        finalText,
        verdict,
        stateless.verdict,
        stateless.reason,
        JSON.stringify(candidateFacts),
        JSON.stringify(triggeredPolicies),
        JSON.stringify(auditTrail),
        txLockId,
        engine,
        latencyMs,
        createdAt,
      ]
    );

    // Commit safe facts to recipient's durable knowledge graph only when released
    if (verdict === "ALLOWED" || verdict === "REWRITTEN") {
      for (const fact of committedFacts) {
        await client.query(
          `INSERT INTO knowledge_facts (
             id, recipient_id, disclosure_id, agent_id, channel, session_id,
             subject, predicate, object, category, span_text, confidence, committed
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, TRUE)`,
          [
            fact.id,
            request.recipientId,
            disclosureId,
            request.agentId,
            request.channel,
            sessionId,
            fact.subject,
            fact.predicate,
            fact.object,
            fact.category,
            fact.spanText,
            fact.confidence,
          ]
        );
      }
    }

    const graph = buildInferenceGraph({
      recipientId: request.recipientId,
      priorFacts,
      candidateFacts: graphCandidateFacts,
      candidateAgentId: request.agentId,
      candidateChannel: request.channel,
      candidateDisclosureId: disclosureId,
      triggeredPolicies,
    });

    const disclosure: DisclosureRecord = {
      id: disclosureId,
      recipientId: request.recipientId,
      agentId: request.agentId,
      channel: request.channel,
      sessionId,
      originalText: request.message,
      finalText,
      verdict,
      statelessVerdict: stateless.verdict,
      statelessReason: stateless.reason,
      extractedFacts: candidateFacts,
      triggeredPolicies,
      auditTrail,
      txLockId,
      extractionEngine: engine,
      latencyMs,
      createdAt,
    };

    return { disclosure, graph, committedFacts };
  });
}
