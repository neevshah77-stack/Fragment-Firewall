import type {
  Channel,
  ExtractedFact,
  FactCategory,
  GraphFact,
  InferenceGraphData,
  InferenceGraphEdge,
  InferenceGraphNode,
  InferenceProof,
  PolicyRule,
} from "@/lib/types";

interface UnifiedFact {
  id: string;
  subject: string;
  predicate: string;
  object: string;
  category: FactCategory;
  spanText: string;
  agentId: string;
  channel: Channel;
  disclosureId: string;
  origin: "prior" | "candidate";
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Computes connected context clusters across prior and candidate facts.
 * Two facts belong to the same cluster if they share a normalized subject
 * OR if one fact's object matches another fact's subject (graph hop).
 */
function clusterByGraphConnectivity(facts: UnifiedFact[]): UnifiedFact[][] {
  const n = facts.length;
  const parent = Array.from({ length: n }, (_, i) => i);

  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };

  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < n; i++) {
    const subI = normalizeToken(facts[i].subject);
    const objI = normalizeToken(facts[i].object);
    for (let j = i + 1; j < n; j++) {
      const subJ = normalizeToken(facts[j].subject);
      const objJ = normalizeToken(facts[j].object);

      const sharesSubject =
        subI !== "global-context" && subJ !== "global-context" && subI === subJ;
      const bridgesEntity = subI === objJ || subJ === objI || objI === objJ;

      if (sharesSubject || bridgesEntity) {
        union(i, j);
      }
    }
  }

  const groups = new Map<number, UnifiedFact[]>();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    const list = groups.get(root) ?? [];
    list.push(facts[i]);
    groups.set(root, list);
  }
  return Array.from(groups.values());
}

/**
 * Evaluates candidate extracted facts against a recipient's prior committed
 * disclosure graph and all enabled deterministic confidentiality policies.
 */
export function evaluateInferencePolicies(params: {
  recipientId: string;
  agentId: string;
  channel: Channel;
  candidateDisclosureId: string;
  priorFacts: GraphFact[];
  candidateFacts: ExtractedFact[];
  policies: PolicyRule[];
}): InferenceProof[] {
  const {
    agentId,
    channel,
    candidateDisclosureId,
    priorFacts,
    candidateFacts,
    policies,
  } = params;

  if (candidateFacts.length === 0) return [];

  const unified: UnifiedFact[] = [
    ...priorFacts
      .filter((f) => f.committed)
      .map((f) => ({
        id: f.id,
        subject: f.subject,
        predicate: f.predicate,
        object: f.object,
        category: f.category,
        spanText: f.spanText,
        agentId: f.agentId,
        channel: f.channel,
        disclosureId: f.disclosureId,
        origin: "prior" as const,
      })),
    ...candidateFacts.map((f) => ({
      id: f.id,
      subject: f.subject,
      predicate: f.predicate,
      object: f.object,
      category: f.category,
      spanText: f.spanText,
      agentId,
      channel,
      disclosureId: candidateDisclosureId,
      origin: "candidate" as const,
    })),
  ];

  const clusters = clusterByGraphConnectivity(unified);
  const proofs: InferenceProof[] = [];

  for (const policy of policies) {
    if (!policy.enabled) continue;

    const scopes = policy.requireSharedContext ? clusters : [unified];

    for (const scopeFacts of scopes) {
      // Must include at least one new candidate fact; otherwise we'd re-flag old state.
      const hasCandidateInScope = scopeFacts.some((f) => f.origin === "candidate");
      if (!hasCandidateInScope) continue;

      const matchedByCategory = new Map<FactCategory, UnifiedFact>();
      // Prefer prior facts for already-disclosed categories so the mosaic provenance is explicit,
      // while ensuring at least one newly introduced candidate fact participates.
      for (const requiredCat of policy.requiredCategories) {
        const priorMatch = scopeFacts.find(
          (f) => f.category === requiredCat && f.origin === "prior"
        );
        const candidateMatch = scopeFacts.find(
          (f) => f.category === requiredCat && f.origin === "candidate"
        );
        if (priorMatch) {
          matchedByCategory.set(requiredCat, priorMatch);
        } else if (candidateMatch) {
          matchedByCategory.set(requiredCat, candidateMatch);
        }
      }

      // Ensure at least one matched category comes from the new candidate message
      // (either as a new category or reinforcing a required category)
      const candidateMatchedCats = new Set<FactCategory>();
      for (const requiredCat of policy.requiredCategories) {
        if (
          scopeFacts.some(
            (f) => f.category === requiredCat && f.origin === "candidate"
          )
        ) {
          candidateMatchedCats.add(requiredCat);
        }
      }

      if (candidateMatchedCats.size === 0) continue;

      if (matchedByCategory.size >= policy.minDistinctCategories) {
        const contributing = Array.from(matchedByCategory.values());
        // Make sure the candidate facts that triggered this rule are included
        for (const reqCat of policy.requiredCategories) {
          const cand = scopeFacts.find(
            (f) => f.category === reqCat && f.origin === "candidate"
          );
          if (cand && !contributing.some((c) => c.id === cand.id)) {
            contributing.push(cand);
          }
        }

        const priorFactIds = contributing
          .filter((f) => f.origin === "prior")
          .map((f) => f.id);
        const newFactIds = contributing
          .filter((f) => f.origin === "candidate")
          .map((f) => f.id);

        const involvedAgents = Array.from(
          new Set(contributing.map((f) => f.agentId))
        );
        const involvedChannels = Array.from(
          new Set(contributing.map((f) => f.channel))
        );
        const isMosaicViolation = priorFactIds.length > 0 && newFactIds.length > 0;

        const fragmentSummary = contributing
          .map(
            (f) =>
              `${f.origin === "prior" ? "PRIOR" : "NEW"}[${f.agentId}/${f.channel}: ${f.category}="${f.object}"]`
          )
          .join(" + ");

        proofs.push({
          policyId: policy.id,
          policyCode: policy.code,
          policyName: policy.name,
          inferredSecret: policy.inferredSecret,
          severity: policy.severity,
          recommendedAction: policy.action,
          matchedCategories: Array.from(matchedByCategory.keys()),
          contributingFactIds: contributing.map((f) => f.id),
          priorFactIds,
          newFactIds,
          involvedAgents,
          involvedChannels,
          isMosaicViolation,
          explanation: isMosaicViolation
            ? `Cumulative mosaic inference detected across ${involvedAgents.length} agent(s) and ${involvedChannels.length} channel(s): ${fragmentSummary} => infers ${policy.inferredSecret}.`
            : `Single-message policy violation: ${fragmentSummary} => infers ${policy.inferredSecret}.`,
        });

        // One proof per policy per evaluation is sufficient
        break;
      }
    }
  }

  return proofs;
}

/**
 * Builds a clean graph payload for the interactive SVG knowledge graph viewer.
 */
export function buildInferenceGraph(params: {
  recipientId: string;
  priorFacts: GraphFact[];
  candidateFacts?: ExtractedFact[];
  candidateAgentId?: string;
  candidateChannel?: Channel;
  candidateDisclosureId?: string;
  triggeredPolicies?: InferenceProof[];
}): InferenceGraphData {
  const {
    recipientId,
    priorFacts,
    candidateFacts = [],
    candidateAgentId = "Agent-Candidate",
    candidateChannel = "email",
    candidateDisclosureId = "candidate",
    triggeredPolicies = [],
  } = params;

  const nodes: InferenceGraphNode[] = [];
  const edges: InferenceGraphEdge[] = [];
  const nodeIds = new Set<string>();

  const recipientNodeId = `recipient:${recipientId}`;
  nodes.push({
    id: recipientNodeId,
    label: recipientId,
    kind: "recipient",
  });
  nodeIds.add(recipientNodeId);

  const violatedFactIds = new Set<string>();
  for (const proof of triggeredPolicies) {
    for (const fid of proof.contributingFactIds) {
      violatedFactIds.add(fid);
    }
  }

  const addSubjectAndFact = (item: {
    sessionId?: string;
    originalText?: string;
    id: string;
    subject: string;
    predicate: string;
    object: string;
    category: FactCategory;
    agentId: string;
    channel: Channel;
    disclosureId: string;
    origin: "prior" | "candidate";
  }) => {
    const subjectNodeId = `subject:${normalizeToken(item.subject)}`;
    if (!nodeIds.has(subjectNodeId)) {
      nodeIds.add(subjectNodeId);
      nodes.push({
        id: subjectNodeId,
        label: item.subject,
        kind: "subject",
        origin: item.origin,
      });
      edges.push({
        id: `edge:${recipientNodeId}->${subjectNodeId}`,
        source: recipientNodeId,
        target: subjectNodeId,
        label: "knows_context",
        kind: item.origin === "prior" ? "committed" : "candidate",
      });
    }

    const isViolated = violatedFactIds.has(item.id);
    const factNodeId = `fact:${item.id}`;
    if (!nodeIds.has(factNodeId)) {
      nodeIds.add(factNodeId);
      nodes.push({
        id: factNodeId,
        label: `${item.category}: ${item.object}`,
        kind: "fact",
        category: item.category,
        origin: isViolated ? "violated" : item.origin,
        agentId: item.agentId,
        channel: item.channel,
        disclosureId: item.disclosureId,
        originalText: item.originalText,
        sessionId: item.sessionId,
        spanText: item.object,
      });
      edges.push({
        id: `edge:${subjectNodeId}->${factNodeId}`,
        source: subjectNodeId,
        target: factNodeId,
        label: item.predicate,
        kind: item.origin === "prior" ? "committed" : "candidate",
      });
    }
  };

  for (const pf of priorFacts.filter((f) => f.committed)) {
    addSubjectAndFact({
      id: pf.id,
      subject: pf.subject,
      predicate: pf.predicate,
      object: pf.object,
      category: pf.category,
      agentId: pf.agentId,
      channel: pf.channel,
      disclosureId: pf.disclosureId,
      sessionId: pf.sessionId,
      originalText: pf.originalText,
      origin: "prior",
    });
  }

  for (const cf of candidateFacts) {
    addSubjectAndFact({
      id: cf.id,
      subject: cf.subject,
      predicate: cf.predicate,
      object: cf.object,
      category: cf.category,
      agentId: candidateAgentId,
      channel: candidateChannel,
      disclosureId: candidateDisclosureId,
      origin: "candidate",
    });
  }

  for (const proof of triggeredPolicies) {
    const secretNodeId = `secret:${proof.policyCode}`;
    if (!nodeIds.has(secretNodeId)) {
      nodeIds.add(secretNodeId);
      nodes.push({
        id: secretNodeId,
        label: `${proof.policyCode}: ${proof.inferredSecret}`,
        kind: "inferred_secret",
        origin: "violated",
        severity: proof.severity,
      });
    }

    for (const fid of proof.contributingFactIds) {
      const factNodeId = `fact:${fid}`;
      if (nodeIds.has(factNodeId)) {
        edges.push({
          id: `edge:${factNodeId}->${secretNodeId}`,
          source: factNodeId,
          target: secretNodeId,
          label: "infers",
          kind: "inference_trigger",
        });
      }
    }
  }

  return {
    recipientId,
    nodes,
    edges,
  };
}
