import { Clock3, FileSearch, ShieldCheck, ShieldX, FilePenLine } from "lucide-react";
import type { DisclosureRecord, InferenceGraphData } from "@/lib/types";
import { channels, category, explain, formatTime, secretName, sentence, recipientName } from "@/lib/display";
import { StatelessBadge, VerdictBadge } from "./StatusBadge";

export function Highlight({ text, spans }: { text: string; spans: string[] }) {
  const unique = [...new Set(spans.filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!unique.length) return text;
  const pattern = unique.map((span) => span.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  return text
    .split(new RegExp(`(${pattern})`, "gi"))
    .map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

export function Message({ record: d }: { record: DisclosureRecord }) {
  const rewrite = d.verdict === "REWRITTEN";
  const targets = d.triggeredPolicies.flatMap((p) => p.newFactIds);
  const spans = d.extractedFacts.filter((f) => !rewrite || targets.includes(f.id));
  return (
    <div className={`message-diff ${d.verdict}`}>
      <p>
        <Highlight text={d.originalText} spans={spans.map((f) => f.spanText)} />
      </p>
      {rewrite && (
        <div className="released">
          <strong>
            <ShieldCheck /> Re-checked and released
          </strong>
          <p>
            <Highlight text={d.finalText} spans={spans.map((f) => f.replacementHint)} />
          </p>
        </div>
      )}
    </div>
  );
}

export function Decision({
  record: d,
  graph,
  inspect,
  compact = false,
}: {
  record: DisclosureRecord;
  graph?: InferenceGraphData;
  inspect?: () => void;
  compact?: boolean;
}) {
  const proof = d.triggeredPolicies[0];
  const Icon = { ALLOWED: ShieldCheck, REWRITTEN: FilePenLine, BLOCKED: ShieldX }[d.verdict];
  return (
    <div className={`decision ${d.verdict} ${compact ? "compact" : ""}`}>
      <div className="decision-main">
        <div className="row wrap">
          <h2>
            <Icon />
            {d.verdict === "REWRITTEN" ? "Rewritten and released" : `Disclosure ${d.verdict.toLowerCase()}`}
          </h2>
          {proof && <code>{proof.policyCode}</code>}
          <span className="latency">
            <Clock3 />
            {d.latencyMs} ms
          </span>
        </div>
        <p>{explain(d, graph)}</p>
      </div>
      {inspect && (
        <button className="btn" onClick={inspect}>
          <FileSearch />
          View evidence
        </button>
      )}
    </div>
  );
}

export function Evidence({ record: d }: { record: DisclosureRecord }) {
  return (
    <article className="stack evidence" data-testid="evidence">
      <div className="between">
        <h3>
          {d.agentId} · {channels[d.channel]}
        </h3>
        <VerdictBadge verdict={d.verdict} />
      </div>
      <div className="muted small">
        To {recipientName(d.recipientId)} · {formatTime(d.createdAt)} · {d.latencyMs} ms
      </div>
      <Message record={d} />
      <section>
        <h3>Proposed facts</h3>
        {d.extractedFacts.length > 0 && (
          <div className="fact-list">
            {d.extractedFacts.map((f) => (
              <div key={f.id}>
                <span>{category(f.category)}</span>
                <strong>{f.object}</strong>
                <span>{f.subject}</span>
              </div>
            ))}
          </div>
        )}
        <p>{explain(d)}</p>
        {d.verdict === "BLOCKED" && (
          <p className="danger-text">
            The gateway withheld the entire message. No proposed facts entered recipient knowledge.
          </p>
        )}
      </section>
      <section>
        <StatelessBadge verdict={d.statelessVerdict} />
        <p>{d.statelessReason}</p>
      </section>
      {d.triggeredPolicies.map((proof) => (
        <section key={proof.policyId}>
          <h3>
            {proof.policyCode} · {secretName(proof.inferredSecret)}
          </h3>
          <p>
            {proof.policyName} · {sentence(proof.severity)} · {sentence(proof.recommendedAction)}
          </p>
          <p className="technical">{proof.explanation}</p>
        </section>
      ))}
      <details>
        <summary>Audit trail ({d.auditTrail.length})</summary>
        <ol className="audit">
          {d.auditTrail.map((step) => (
            <li key={step.step}>
              <strong>{sentence(step.step)}</strong> · {step.status} · {step.durationMs} ms
              <p>{step.detail}</p>
            </li>
          ))}
        </ol>
        <p>
          Step timings are approximate. The gateway reports decision latency before persistence, with a 1 ms
          minimum.
        </p>
      </details>
      <dl className="metadata">
        <dt>Extractor</dt>
        <dd>{d.extractionEngine === "llm" ? "OpenAI assisted" : "Deterministic"}</dd>
        <dt>Session</dt>
        <dd>{d.sessionId}</dd>
        <dt>Transaction</dt>
        <dd>{d.txLockId}</dd>
        <dt>Record</dt>
        <dd>{d.id}</dd>
      </dl>
      <details>
        <summary>Full disclosure record</summary>
        <pre>{JSON.stringify(d, null, 2)}</pre>
      </details>
    </article>
  );
}
