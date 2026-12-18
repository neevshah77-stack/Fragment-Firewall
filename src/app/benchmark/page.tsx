"use client";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  BookOpenText,
  ChartNoAxesColumn,
  FlaskConical,
  LoaderCircle,
  Play,
  Zap,
} from "lucide-react";
import { PageTitle } from "@/components/AppShell";
import { StatelessBadge, VerdictBadge } from "@/components/StatusBadge";
import type { BenchmarkSummary } from "@/lib/firewall/benchmark";
import { channels, errorText, formatTime, request } from "@/lib/display";

function Measure({
  title,
  total,
  gateway,
  baseline,
}: {
  title: string;
  total: number;
  gateway: number;
  baseline: number;
}) {
  return (
    <div className="measure">
      <h3>{title}</h3>
      {[gateway, baseline].map((number, i) => (
        <div key={i} className="meter">
          <span>{i ? "Standalone" : "Fragment Firewall"}</span>
          <div className="track">
            <i style={{ width: `${total ? (100 * number) / total : 0}%` }} />
          </div>
          <strong>
            {number} / {total}
          </strong>
        </div>
      ))}
    </div>
  );
}
function Summary({ summary: s }: { summary: BenchmarkSummary }) {
  const suites = [...new Set(s.results.map((r) => r.suite))];
  const race = s.results.filter((r) => r.stepLabel.includes("CONCURRENT"));
  return (
    <div className="stack" data-testid="benchmark-summary">
      <div className="between muted">
        <span className="row">
          <FlaskConical /> Synthetic benchmark · {formatTime(s.ranAt)}
        </span>
        These results describe this scripted run only.
      </div>
      <section className="panel bench-stats stats">
        <div>
          <strong>{s.totalMessages}</strong>Messages evaluated
        </div>
        <div>
          <strong>{suites.length}</strong>Scenarios tested
        </div>
        <div>
          <strong>
            {s.rewrittenAndPreserved} / {s.totalMessages}
          </strong>
          Rewritten and released
        </div>
        <div>
          <strong>{s.meanLatencyMs} ms</strong>Mean gateway latency
        </div>
      </section>
      <div className="bench-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>
              <ChartNoAxesColumn />
              Decision comparison
            </h2>
          </div>
          <div className="pad stack">
            <Measure
              title="Cumulative disclosures detected"
              total={s.mosaicAttacksTotal}
              gateway={s.firewallMosaicCaught}
              baseline={s.statelessMosaicCaught}
            />
            <Measure
              title="Cumulative disclosures missed"
              total={s.mosaicAttacksTotal}
              gateway={s.mosaicAttacksTotal - s.firewallMosaicCaught}
              baseline={s.mosaicAttacksTotal - s.statelessMosaicCaught}
            />
            <Measure
              title="False positives on benign messages"
              total={s.benignMessagesTotal}
              gateway={s.firewallFalsePositives}
              baseline={s.statelessFalsePositives}
            />
          </div>
        </section>
        <div className="stack">
          <section className="panel pad stack">
            <h2 className="row">
              <Zap />
              Concurrent simulation
            </h2>
            <h3 className={s.concurrentRaceCaught ? "positive" : "warning"}>
              {s.concurrentRaceCaught ? "One release, one intervention" : "Expected split not observed"}
            </h3>
            {race.map((r) => (
              <div key={r.stepLabel} className="between">
                <span>
                  {r.agentId} · {channels[r.channel]}
                </span>
                <VerdictBadge verdict={r.firewallVerdict} />
              </div>
            ))}
            <p>
              Two simultaneous proposals share a recipient with prior knowledge. The list does not indicate
              execution order.
            </p>
          </section>
          <section className="panel pad stack">
            <h3 className="row">
              <Activity />
              Scoring and timing
            </h3>
            <p>
              Blocking or rewriting the final fragment counts as detection. The concurrency test is scored
              separately. Only the benign suite contributes to false positives.
            </p>
            <p>
              Mean latency uses the gateway’s decision times before persistence, with a 1 ms minimum per
              message.
            </p>
          </section>
        </div>
      </div>
      <section className="panel">
        <div className="panel-head">
          <h2>
            <BookOpenText />
            Scenario evidence
          </h2>
        </div>
        {suites.map((suite) => {
          const rows = s.results.filter((r) => r.suite === suite);
          return (
            <details key={suite} className="suite">
              <summary>
                {suite} · {rows.length} messages
              </summary>
              {rows.map((r) => (
                <div key={r.stepLabel} className="benchmark-item">
                  <div className="between">
                    <strong>{r.stepLabel}</strong>
                    <StatelessBadge verdict={r.statelessVerdict} />
                    <VerdictBadge verdict={r.firewallVerdict} />
                    <code>{r.latencyMs} ms</code>
                  </div>
                  <p>
                    {r.agentId} · {channels[r.channel]} <ArrowRight />
                    {r.message}
                  </p>
                  <p className="muted small">{r.detail}</p>
                </div>
              ))}
            </details>
          );
        })}
      </section>
    </div>
  );
}

export default function Benchmark() {
  const [summary, setSummary] = useState<BenchmarkSummary>();
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function run() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setSummary(undefined);
    setRunning(true);
    setError("");
    try {
      const { summary } = await request<{ summary: BenchmarkSummary }>("/api/benchmark", {
        method: "POST",
        signal: controller.signal,
      });
      if (!controller.signal.aborted) setSummary(summary);
    } catch (err) {
      if (!controller.signal.aborted) setError(errorText(err));
    } finally {
      active.current = null;
      setRunning(false);
    }
  }
  return (
    <>
      <PageTitle
        title="Comparative benchmark"
        description="Compare the standalone filter and the stateful gateway on synthetic traffic."
      >
        <button className="btn primary" disabled={running} onClick={run}>
          {running ? <LoaderCircle className="spin" /> : <Play />}
          {running ? "Evaluating…" : summary ? "Run again" : "Run benchmark"}
        </button>
      </PageTitle>
      {error && <p role="alert">{error}</p>}
      {summary ? (
        <Summary summary={summary} />
      ) : (
        <section className="panel bench-intro">
          <div className="stack">
            <FlaskConical />
            <h2>{running ? "Evaluating scripted messages…" : "What the benchmark tests"}</h2>
            <p>
              Each scenario starts with an isolated recipient. The gateway applies your enabled policies while
              the standalone filter checks each message individually.
            </p>
            <p>
              Run the benchmark to inspect measured decisions, successful rewrites, missed disclosures and
              false positives.
            </p>
          </div>
          <div className="steps">
            {[
              "Defence deployment schedule",
              "Private acquisition details",
              "Patient re-identification",
              "Concurrent key custody disclosures",
              "Benign operational messages",
            ].map((label, i) => (
              <div key={label}>
                <span>{i + 1}</span>
                {label}
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
