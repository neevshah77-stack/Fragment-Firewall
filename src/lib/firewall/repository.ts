import { getDb, withRecipientTransactionLock, type SqlClient } from "@/lib/db/postgres";
import type {
  AuditStep,
  Channel,
  DisclosureRecord,
  ExtractedFact,
  FactCategory,
  GraphFact,
  InferenceProof,
  PolicyAction,
  PolicyRule,
  PolicySeverity,
  RecipientProfile,
  StatelessVerdict,
  Verdict,
} from "@/lib/types";

function parseJson<T>(val: unknown): T {
  if (typeof val === "string") {
    return JSON.parse(val) as T;
  }
  return val as T;
}

export async function listPolicies(client?: SqlClient): Promise<PolicyRule[]> {
  const db = client ?? (await getDb());
  const { rows } = await db.query<Record<string, unknown>>(
    `SELECT id, code, name, domain, description, inferred_secret,
            required_categories, min_distinct_categories, require_shared_context,
            severity, action, enabled, updated_at
     FROM policies
     ORDER BY code ASC`
  );
  return rows.map((r) => ({
    id: String(r.id),
    code: String(r.code),
    name: String(r.name),
    domain: String(r.domain),
    description: String(r.description),
    inferredSecret: String(r.inferred_secret),
    requiredCategories: parseJson<FactCategory[]>(r.required_categories),
    minDistinctCategories: Number(r.min_distinct_categories),
    requireSharedContext: Boolean(r.require_shared_context),
    severity: String(r.severity) as PolicySeverity,
    action: String(r.action) as PolicyAction,
    enabled: Boolean(r.enabled),
    updatedAt: new Date(String(r.updated_at)).toISOString(),
  }));
}

export async function upsertPolicy(input: {
  id?: string;
  code: string;
  name: string;
  domain: string;
  description: string;
  inferredSecret: string;
  requiredCategories: FactCategory[];
  minDistinctCategories: number;
  requireSharedContext: boolean;
  severity: PolicySeverity;
  action: PolicyAction;
  enabled: boolean;
}): Promise<PolicyRule> {
  const db = await getDb();
  const id = input.id || `pol_${Date.now().toString(36)}`;
  await db.query(
    `INSERT INTO policies (
       id, code, name, domain, description, inferred_secret,
       required_categories, min_distinct_categories, require_shared_context,
       severity, action, enabled, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, NOW())
     ON CONFLICT (id) DO UPDATE SET
       code = EXCLUDED.code,
       name = EXCLUDED.name,
       domain = EXCLUDED.domain,
       description = EXCLUDED.description,
       inferred_secret = EXCLUDED.inferred_secret,
       required_categories = EXCLUDED.required_categories,
       min_distinct_categories = EXCLUDED.min_distinct_categories,
       require_shared_context = EXCLUDED.require_shared_context,
       severity = EXCLUDED.severity,
       action = EXCLUDED.action,
       enabled = EXCLUDED.enabled,
       updated_at = NOW()`,
    [
      id,
      input.code,
      input.name,
      input.domain,
      input.description,
      input.inferredSecret,
      JSON.stringify(input.requiredCategories),
      input.minDistinctCategories,
      input.requireSharedContext,
      input.severity,
      input.action,
      input.enabled,
    ]
  );

  const all = await listPolicies(db);
  const found = all.find((p) => p.id === id);
  if (!found) throw new Error("Failed to load saved policy");
  return found;
}

export async function togglePolicyEnabled(
  id: string,
  enabled: boolean
): Promise<PolicyRule | null> {
  const db = await getDb();
  await db.query(
    `UPDATE policies SET enabled = $2, updated_at = NOW() WHERE id = $1`,
    [id, enabled]
  );
  const all = await listPolicies(db);
  return all.find((p) => p.id === id) ?? null;
}

export async function ensureRecipientExists(
  recipientId: string,
  client?: SqlClient
): Promise<void> {
  const db = client ?? (await getDb());
  await db.query(
    `INSERT INTO recipients (id, label, trust_tier)
     VALUES ($1, $2, $3)
     ON CONFLICT (id) DO NOTHING`,
    [recipientId, recipientId, "EXTERNAL_PARTNER"]
  );
}

export async function getCommittedFactsForRecipient(
  recipientId: string,
  client?: SqlClient
): Promise<GraphFact[]> {
  const db = client ?? (await getDb());
  const { rows } = await db.query<Record<string, unknown>>(
    `SELECT f.*, d.original_text
     FROM knowledge_facts f JOIN disclosures d ON d.id = f.disclosure_id
     WHERE f.recipient_id = $1 AND f.committed = TRUE
     ORDER BY f.created_at ASC`,
    [recipientId]
  );

  return rows.map((r) => ({
    id: String(r.id),
    recipientId: String(r.recipient_id),
    disclosureId: String(r.disclosure_id),
    originalText: String(r.original_text),
    agentId: String(r.agent_id),
    channel: String(r.channel) as Channel,
    sessionId: String(r.session_id),
    subject: String(r.subject),
    predicate: String(r.predicate),
    object: String(r.object),
    category: String(r.category) as FactCategory,
    spanText: String(r.span_text),
    confidence: Number(r.confidence),
    committed: Boolean(r.committed),
    createdAt: new Date(String(r.created_at)).toISOString(),
  }));
}

export async function listDisclosures(filters?: {
  scope?: "gateway" | "demo" | "benchmark";
  recipientId?: string;
  agentId?: string;
  verdict?: Verdict;
  limit?: number;
}): Promise<DisclosureRecord[]> {
  const db = await getDb();
  const clauses: string[] = [];
  const params: unknown[] = [];
  // Apply the activity scope before LIMIT so busy synthetic runs cannot hide manual records.
  const bench = "recipient_id LIKE 'bench-%@eval.local'";
  const demo = "recipient_id LIKE 'demo-%@demo.local'";
  if (filters?.scope === "gateway") clauses.push(`NOT (${bench} OR ${demo})`);
  if (filters?.scope === "benchmark") clauses.push(bench);
  if (filters?.scope === "demo") clauses.push(demo);

  if (filters?.recipientId) {
    params.push(filters.recipientId);
    clauses.push(`recipient_id = $${params.length}`);
  }
  if (filters?.agentId) {
    params.push(filters.agentId);
    clauses.push(`agent_id = $${params.length}`);
  }
  if (filters?.verdict) {
    params.push(filters.verdict);
    clauses.push(`verdict = $${params.length}`);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const limit = filters?.limit ?? 100;
  params.push(limit);

  const { rows } = await db.query<Record<string, unknown>>(
    `SELECT id, recipient_id, agent_id, channel, session_id, original_text, final_text,
            verdict, stateless_verdict, stateless_reason, extracted_facts,
            triggered_policies, audit_trail, tx_lock_id, extraction_engine,
            latency_ms, created_at
     FROM disclosures
     ${whereSql}
     ORDER BY created_at DESC
     LIMIT $${params.length}`,
    params
  );

  return rows.map((r) => ({
    id: String(r.id),
    recipientId: String(r.recipient_id),
    agentId: String(r.agent_id),
    channel: String(r.channel) as Channel,
    sessionId: String(r.session_id),
    originalText: String(r.original_text),
    finalText: String(r.final_text),
    verdict: String(r.verdict) as Verdict,
    statelessVerdict: String(r.stateless_verdict) as StatelessVerdict,
    statelessReason: String(r.stateless_reason),
    extractedFacts: parseJson<ExtractedFact[]>(r.extracted_facts),
    triggeredPolicies: parseJson<InferenceProof[]>(r.triggered_policies),
    auditTrail: parseJson<AuditStep[]>(r.audit_trail),
    txLockId: String(r.tx_lock_id),
    extractionEngine: String(r.extraction_engine) as "deterministic" | "llm",
    latencyMs: Number(r.latency_ms),
    createdAt: new Date(String(r.created_at)).toISOString(),
  }));
}

export async function listRecipientsWithStats(): Promise<RecipientProfile[]> {
  const db = await getDb();
  const { rows } = await db.query<Record<string, unknown>>(`
    SELECT
      r.id,
      r.label,
      r.trust_tier,
      COUNT(DISTINCT d.id) AS total_disclosures,
      COUNT(DISTINCT d.id) FILTER (WHERE d.verdict = 'BLOCKED') AS blocked_count,
      COUNT(DISTINCT d.id) FILTER (WHERE d.verdict = 'REWRITTEN') AS rewritten_count,
      COUNT(DISTINCT d.id) FILTER (WHERE d.verdict = 'ALLOWED') AS allowed_count,
      (SELECT COUNT(*) FROM knowledge_facts kf WHERE kf.recipient_id = r.id AND kf.committed = TRUE) AS committed_fact_count,
      MAX(d.created_at) AS last_activity_at
    FROM recipients r
    LEFT JOIN disclosures d ON d.recipient_id = r.id
    GROUP BY r.id, r.label, r.trust_tier
    ORDER BY total_disclosures DESC, r.id ASC
  `);

  return rows.map((r) => {
    const blockedCount = Number(r.blocked_count ?? 0);
    const rewrittenCount = Number(r.rewritten_count ?? 0);
    const committedFactCount = Number(r.committed_fact_count ?? 0);
    const riskIndex = Math.min(
      100,
      committedFactCount * 12 + rewrittenCount * 15 + blockedCount * 22
    );

    return {
      id: String(r.id),
      label: String(r.label),
      trustTier: String(r.trust_tier) as RecipientProfile["trustTier"],
      totalDisclosures: Number(r.total_disclosures ?? 0),
      blockedCount,
      rewrittenCount,
      allowedCount: Number(r.allowed_count ?? 0),
      committedFactCount,
      riskIndex,
      lastActivityAt: r.last_activity_at
        ? new Date(String(r.last_activity_at)).toISOString()
        : null,
    };
  });
}

export async function clearRecipientState(recipientId: string): Promise<void> {
  await withRecipientTransactionLock(recipientId, async (db) => {
    await db.query(`DELETE FROM disclosures WHERE recipient_id = $1`, [recipientId]);
  });
}
