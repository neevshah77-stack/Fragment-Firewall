import type { DisclosureRecord, FactCategory, InferenceGraphData, ScenarioPreset } from "./types";
export const scenarios = [
  {
    name: "Defence logistics",
    context: "Operation Meridian",
    categories: ["unit", "location", "temporal"],
    secret: "classified secret",
  },
  {
    name: "Financial acquisition",
    context: "Deal Horizon",
    categories: ["company", "valuation", "deal_stage"],
    secret: "private deal",
  },
  {
    name: "Cybersecurity",
    context: "Incident INC-904",
    categories: ["asset", "vulnerability", "attack_vector"],
    secret: "attack plan",
  },
] satisfies { name: string; context: string; categories: FactCategory[]; secret: string }[];
export const channels = { email: "Email", slack: "Slack", jira: "Jira", webhook: "Webhook" };
export const modes = {
  ENFORCE: "Enforce policy",
  REWRITE_IF_POSSIBLE: "Rewrite if possible",
  AUDIT_ONLY: "Audit only",
};
export const sentence = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1).toLowerCase().replaceAll("_", " ");
export const category = (value: FactCategory) => (value === "temporal" ? "Time" : sentence(value));
export const secretName = (value: string) =>
  ({
    MNPI_ACQUISITION_DISCLOSURE: "Non-public acquisition details",
    HIPAA_PHI_REIDENTIFICATION: "Patient re-identification",
    CONFIDENTIAL_DEPLOYMENT_SCHEDULE: "Confidential deployment schedule",
    ACTIONABLE_EXPLOIT_BLUEPRINT: "Actionable exploit blueprint",
    KEY_CUSTODY_COMPROMISE_WINDOW: "Key custody compromise window",
  })[value] || sentence(value);
export const formatTime = (time: string) =>
  new Date(time).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
export const scopeOf = (id: string) =>
  /^bench-.*@eval\.local$/.test(id) ? "benchmark" : /^demo-.*@demo\.local$/.test(id) ? "demo" : "gateway";
export const recipientName = (id: string) =>
  scopeOf(id) === "gateway"
    ? id
    : id
        .split("@")[0]
        .replace(/-([\da-f]{8})-[\da-f-]{27}$/i, " · $1")
        .replaceAll("-", " ");
export function newRun(name: string) {
  return `demo-${name}-${crypto.randomUUID()}@demo.local`;
}
export function presetPayload(preset: ScenarioPreset, step: number, recipientId: string) {
  const { agentId, channel, sessionId, message, mode } = preset.steps[step];
  return { recipientId, agentId, channel, sessionId, message, mode };
}
export function explain(record: DisclosureRecord, graph?: InferenceGraphData) {
  if (!record.extractedFacts.length)
    return "No structured facts recognized. This result does not guarantee that the message contains no sensitive information.";
  const proof = record.triggeredPolicies[0];
  if (!proof)
    return "No restricted pattern detected. Recognized facts were added to this recipient’s history.";
  const prior =
    graph?.nodes
      .filter((n) => proof.priorFactIds.includes(n.id.slice(5)) && n.kind === "fact")
      .flatMap((n) => (n.category ? [category(n.category).toLowerCase()] : [])) ?? [];
  const proposed = record.extractedFacts
    .filter((f) => proof.newFactIds.includes(f.id))
    .map((f) => category(f.category).toLowerCase());
  const list = (items: string[]) => new Intl.ListFormat("en").format([...new Set(items)]);
  const cause = prior.length
    ? `The recipient already knows the ${list(prior)}. Adding the ${list(proposed)} would reveal`
    : proof.isMosaicViolation
      ? "Combined with prior disclosures, this message would reveal"
      : "This message alone would reveal";
  const secret = secretName(proof.inferredSecret).toLowerCase();
  const article =
    proof.inferredSecret === "CONFIDENTIAL_DEPLOYMENT_SCHEDULE"
      ? "the "
      : proof.inferredSecret === "ACTIONABLE_EXPLOIT_BLUEPRINT"
        ? "an "
        : proof.inferredSecret === "KEY_CUSTODY_COMPROMISE_WINDOW"
          ? "a "
          : "";
  return `${cause} ${article}${secret}.${record.verdict === "ALLOWED" ? " Audit-only mode allowed release despite the match." : ""}`;
}
export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || "Could not reach the gateway. Try again.");
  }
  return response.json();
}
export const send = <T>(path: string, body: unknown, signal?: AbortSignal, method = "POST") =>
  request<T>(path, {
    method,
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Request failed. Try again.";
