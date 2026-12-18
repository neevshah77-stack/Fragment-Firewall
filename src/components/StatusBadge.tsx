import { CircleCheck, OctagonX, PenLine, ShieldAlert } from "lucide-react";
import type { PolicySeverity, StatelessVerdict, Verdict } from "@/lib/types";
import { sentence } from "@/lib/display";
export const verdictIcons = { ALLOWED: CircleCheck, BLOCKED: OctagonX, REWRITTEN: PenLine };
export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const Icon = verdictIcons[verdict];
  return (
    <span className={`verdict ${verdict}`}>
      <Icon />
      {sentence(verdict)}
    </span>
  );
}
export function StatelessBadge({ verdict }: { verdict: StatelessVerdict }) {
  return <span className={`baseline ${verdict}`}>Standalone · {sentence(verdict)}</span>;
}
export function SeverityBadge({ severity }: { severity: PolicySeverity }) {
  return (
    <span className={`severity ${severity}`}>
      <ShieldAlert />
      {sentence(severity)}
    </span>
  );
}
