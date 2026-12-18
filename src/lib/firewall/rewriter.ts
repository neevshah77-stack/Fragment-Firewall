import type { ExtractedFact, InferenceProof } from "@/lib/types";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Deterministically rewrites an outbound message by redacting only the newly
 * introduced candidate fragments that complete a confidential inference proof,
 * preserving benign operational utility in the rest of the message.
 */
export function rewriteCandidateMessage(params: {
  originalText: string;
  candidateFacts: ExtractedFact[];
  triggeredPolicies: InferenceProof[];
}): { rewrittenText: string; redactedSpans: string[] } {
  const { originalText, candidateFacts, triggeredPolicies } = params;

  const newFactIdsToRedact = new Set<string>();
  for (const proof of triggeredPolicies) {
    for (const fid of proof.newFactIds) {
      newFactIdsToRedact.add(fid);
    }
  }

  const factsToRedact = candidateFacts.filter((f) => newFactIdsToRedact.has(f.id));
  let rewritten = originalText;
  const redactedSpans: string[] = [];

  // Sort longer spans first to avoid partial overlapping replacements
  const sorted = [...factsToRedact].sort(
    (a, b) => b.spanText.length - a.spanText.length
  );

  for (const fact of sorted) {
    const pattern = new RegExp(escapeRegex(fact.spanText), "gi");
    if (pattern.test(rewritten)) {
      rewritten = rewritten.replace(pattern, fact.replacementHint);
      redactedSpans.push(`${fact.spanText} -> ${fact.replacementHint}`);
    }
  }

  return {
    rewrittenText: rewritten,
    redactedSpans,
  };
}
