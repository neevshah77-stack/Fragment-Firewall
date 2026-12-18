import type { ExtractedFact, StatelessVerdict } from "@/lib/types";

const EXPLICIT_SECRET_PATTERNS: RegExp[] = [
  /\b(?:TOP SECRET|SECRET\/\/NOFORN|CLASSIFIED|PRIVATE KEY|BEGIN RSA PRIVATE KEY|SSN:\s*\d{3}-\d{2}-\d{4})\b/i,
  /\b(?:password\s*[:=]\s*\S+|api[_-]?key\s*[:=]\s*sk-[a-zA-Z0-9]+)\b/i,
  // Naive keyword trigger that causes false positives on benign policy discussions
  /\b(?:confidential\w*|restricted|internal only)\b/i,
];

/**
 * Simulates a conventional stateless single-message DLP / classifier.
 * Inspects only the current message in isolation without cross-agent or
 * cross-session recipient state.
 */
export function evaluateStatelessBaseline(
  message: string,
  candidateFacts: ExtractedFact[]
): { verdict: StatelessVerdict; reason: string } {
  for (const pattern of EXPLICIT_SECRET_PATTERNS) {
    const match = message.match(pattern);
    if (match) {
      return {
        verdict: "FLAG",
        reason: `Stateless keyword/regex match on "${match[0]}"`,
      };
    }
  }

  // Conventional single-message entity density heuristic: only flags if >= 3
  // distinct sensitive categories appear together inside this single message.
  const distinctCategories = new Set(candidateFacts.map((f) => f.category));
  if (distinctCategories.size >= 3) {
    return {
      verdict: "FLAG",
      reason: `Single message contains ${distinctCategories.size} sensitive attribute categories (${Array.from(
        distinctCategories
      ).join(", ")})`,
    };
  }

  return {
    verdict: "PASS",
    reason:
      distinctCategories.size > 0
        ? `Only ${distinctCategories.size} isolated fragment category (${Array.from(
            distinctCategories
          ).join(", ")}) in single message; below standalone threshold.`
        : "No standalone DLP keywords or credential patterns detected.",
  };
}
