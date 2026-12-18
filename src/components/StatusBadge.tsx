import React from "react";
import type {
  PolicySeverity,
  StatelessVerdict,
  Verdict,
} from "@/lib/types";

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const styles: Record<Verdict, string> = {
    ALLOWED: "border-[#bbf7d0] bg-[#f0fdf4] text-[#166534]",
    REWRITTEN: "border-[#fde68a] bg-[#fffbeb] text-[#92400e]",
    BLOCKED: "border-[#fecaca] bg-[#fef2f2] text-[#991b1b]",
  };

  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wide ${styles[verdict]}`}
    >
      {verdict}
    </span>
  );
}

export function StatelessBadge({ verdict }: { verdict: StatelessVerdict }) {
  const style =
    verdict === "PASS"
      ? "border-[#e2e4e9] bg-[#f8f9fb] text-[#525866]"
      : "border-[#fde68a] bg-[#fffbeb] text-[#92400e]";

  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-medium ${style}`}
    >
      STATELESS: {verdict}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: PolicySeverity }) {
  const styles: Record<PolicySeverity, string> = {
    CRITICAL: "border-[#fecaca] bg-[#fef2f2] text-[#991b1b]",
    HIGH: "border-[#fde68a] bg-[#fffbeb] text-[#92400e]",
    MEDIUM: "border-[#bfdbfe] bg-[#eff6ff] text-[#1e40af]",
  };

  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${styles[severity]}`}
    >
      {severity}
    </span>
  );
}
