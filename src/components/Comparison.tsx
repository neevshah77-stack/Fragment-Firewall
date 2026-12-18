"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, GitCompareArrows, LoaderCircle } from "lucide-react";
import type { ScenarioPreset } from "@/lib/types";
import type { EvaluateGatewayResult as Result } from "@/lib/firewall/gateway";
import { category, channels, errorText, explain, modes, newRun, presetPayload, send } from "@/lib/display";
import { Evidence, Message } from "./Evidence";
import { VerdictBadge } from "./StatusBadge";
import { Modal } from "./Modal";

export function Comparison({
  preset,
  disabled,
  compact = false,
}: {
  preset: ScenarioPreset;
  disabled: boolean;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const last = preset.steps.length - 1;
  const candidate = preset.steps[last];
  useEffect(() => () => active.current?.abort(), []);
  async function compare() {
    if (active.current) return;
    setOpen(true);
    if (results.length) return;
    setError("");
    const controller = new AbortController();
    active.current = controller;
    const run = (index: number, id: string) =>
      send<Result>("/api/evaluate", presetPayload(preset, index, id), controller.signal);
    try {
      const a = newRun("fresh"),
        b = newRun("informed");
      for (let i = 0; i < last; i++) await run(i, b);
      const pair = await Promise.all([run(last, a), run(last, b)]);
      if (!controller.signal.aborted) setResults(pair);
    } catch (err) {
      if (!controller.signal.aborted) setError(errorText(err));
    } finally {
      if (active.current === controller) active.current = null;
    }
  }
  return (
    <>
      {compact ? (
        <button className="btn primary compare-now" onClick={compare} disabled={disabled}>
          <GitCompareArrows />
          Compare recipients
        </button>
      ) : (
        <button className="compare-strip" onClick={compare} disabled={disabled}>
          <span className="symbol">
            <GitCompareArrows />
          </span>
          <span>
            <strong>Same message. Different risk.</strong>
            <span>See how prior knowledge changes the verdict for two recipients.</span>
          </span>
          <span className="compare-action">
            Compare recipients <ArrowRight />
          </span>
        </button>
      )}
      {open && (
        <Modal
          wide
          title="Same message. Different risk."
          onClose={() => {
            active.current?.abort();
            active.current = null;
            setOpen(false);
          }}
        >
          <div className="stack comparison">
            <div className="shared">
              <span className="small muted">
                {candidate.agentId} · {channels[candidate.channel]} · {modes[candidate.mode]} · Identical
                message
              </span>
              <p>{candidate.message}</p>
            </div>
            {error ? (
              <div role="alert">
                {error}{" "}
                <button className="btn" onClick={compare}>
                  Retry comparison
                </button>
              </div>
            ) : !results.length ? (
              <p className="row" role="status">
                <LoaderCircle className="spin" /> Evaluating two isolated recipient histories…
              </p>
            ) : (
              <>
                <div className="comparison-grid">
                  {results.map(({ disclosure: d, graph }, i) => {
                    const prior = graph.nodes.filter((n) => n.kind === "fact" && n.disclosureId !== d.id);
                    return (
                      <article key={d.id} className={`compare-case ${d.verdict}`}>
                        <h3>Recipient {i === 0 ? "A" : "B"}</h3>
                        <div className="known">
                          <p>Before this message</p>
                          {prior.length ? (
                            prior.map((n) => (
                              <span key={n.id}>
                                {n.category && category(n.category)} · {n.spanText}
                              </span>
                            ))
                          ) : (
                            <span>No prior facts</span>
                          )}
                        </div>
                        <VerdictBadge verdict={d.verdict} />
                        <p>{explain(d, graph)}</p>
                        {d.verdict === "REWRITTEN" && <Message record={d} />}
                        <details>
                          <summary>Inspect evaluation · {d.latencyMs} ms</summary>
                          <Evidence record={d} />
                        </details>
                      </article>
                    );
                  })}
                </div>
                <p className="muted">
                  The agent, channel, session and mode stayed the same.{" "}
                  {results[0].disclosure.statelessVerdict === results[1].disclosure.statelessVerdict
                    ? `The standalone filter returned ${results[0].disclosure.statelessVerdict} for both.`
                    : "Inspect each evaluation for its standalone result."}
                </p>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
