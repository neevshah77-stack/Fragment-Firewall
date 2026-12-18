export type Channel = "email" | "slack" | "jira" | "webhook";

export type PolicySeverity = "CRITICAL" | "HIGH" | "MEDIUM";

export type PolicyAction = "BLOCK" | "REWRITE";

export type EnforcementMode = "ENFORCE" | "REWRITE_IF_POSSIBLE" | "AUDIT_ONLY";

export type Verdict = "ALLOWED" | "REWRITTEN" | "BLOCKED";

export type StatelessVerdict = "PASS" | "FLAG";

export type FactCategory =
  | "unit"
  | "location"
  | "temporal"
  | "mission_objective"
  | "company"
  | "valuation"
  | "deal_stage"
  | "person"
  | "diagnosis"
  | "facility"
  | "asset"
  | "vulnerability"
  | "attack_vector"
  | "key_scope"
  | "custodian"
  | "rotation_window";

export interface ExtractedFact {
  id: string;
  subject: string;
  predicate: string;
  object: string;
  category: FactCategory;
  spanText: string;
  confidence: number;
  replacementHint: string;
}

export interface PolicyRule {
  id: string;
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
  updatedAt: string;
}

export interface GraphFact {
  originalText?: string;
  id: string;
  recipientId: string;
  disclosureId: string;
  agentId: string;
  channel: Channel;
  sessionId: string;
  subject: string;
  predicate: string;
  object: string;
  category: FactCategory;
  spanText: string;
  confidence: number;
  committed: boolean;
  createdAt: string;
}

export interface InferenceProof {
  policyId: string;
  policyCode: string;
  policyName: string;
  inferredSecret: string;
  severity: PolicySeverity;
  recommendedAction: PolicyAction;
  matchedCategories: FactCategory[];
  contributingFactIds: string[];
  priorFactIds: string[];
  newFactIds: string[];
  involvedAgents: string[];
  involvedChannels: Channel[];
  explanation: string;
  isMosaicViolation: boolean;
}

export interface AuditStep {
  step: string;
  status: "OK" | "WARN" | "BLOCK";
  detail: string;
  durationMs: number;
}

export interface DisclosureRecord {
  id: string;
  recipientId: string;
  agentId: string;
  channel: Channel;
  sessionId: string;
  originalText: string;
  finalText: string;
  verdict: Verdict;
  statelessVerdict: StatelessVerdict;
  statelessReason: string;
  extractedFacts: ExtractedFact[];
  triggeredPolicies: InferenceProof[];
  auditTrail: AuditStep[];
  txLockId: string;
  extractionEngine: "deterministic" | "llm";
  latencyMs: number;
  createdAt: string;
}

export interface RecipientProfile {
  id: string;
  label: string;
  trustTier: "EXTERNAL_PARTNER" | "CONTRACTOR" | "PUBLIC_CHANNEL" | "THIRD_PARTY_API";
  totalDisclosures: number;
  blockedCount: number;
  rewrittenCount: number;
  allowedCount: number;
  committedFactCount: number;
  riskIndex: number;
  lastActivityAt: string | null;
}

export interface InferenceGraphNode {
  originalText?: string;
  sessionId?: string;
  id: string;
  label: string;
  kind: "recipient" | "subject" | "fact" | "inferred_secret";
  category?: FactCategory;
  origin?: "prior" | "candidate" | "violated";
  agentId?: string;
  channel?: Channel;
  disclosureId?: string;
  spanText?: string;
  severity?: PolicySeverity;
}

export interface InferenceGraphEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  kind: "committed" | "candidate" | "inference_trigger";
}

export interface InferenceGraphData {
  recipientId: string;
  nodes: InferenceGraphNode[];
  edges: InferenceGraphEdge[];
}

export interface EvaluateRequest {
  recipientId: string;
  agentId: string;
  channel: Channel;
  sessionId?: string;
  message: string;
  mode?: EnforcementMode;
  useLlm?: boolean;
}

export interface ScenarioPreset {
  id: string;
  title: string;
  domain: string;
  description: string;
  recipientId: string;
  steps: Array<{
    label: string;
    agentId: string;
    channel: Channel;
    sessionId: string;
    message: string;
    mode: EnforcementMode;
  }>;
}
