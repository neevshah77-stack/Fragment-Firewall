"use client";

import React, { useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatelessBadge, VerdictBadge } from "@/components/StatusBadge";
import type { BenchmarkSummary } from "@/lib/firewall/benchmark";

export default function BenchmarkPage() {
  const [summary, setSummary] = useState<BenchmarkSummary | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runBenchmark = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/benchmark", { method: "POST" });
      const data = (await res.json()) as {
        summary?: BenchmarkSummary;
        error?: string;
      };
      if (!res.ok || !data.summary) {
        throw new Error(data.error || "Benchmark failed");
      }
      setSummary(data.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Benchmark failed");
    } finally {
      setRunning(false);
    }
  };

  const statelessRate = summary
    ? Math.round(
        (summary.statelessMosaicCaught / Math.max(1, summary.mosaicAttacksTotal)) *
          100
      )
    : 0;

  const firewallRate = summary
    ? Math.round(
        (summary.firewallMosaicCaught / Math.max(1, summary.mosaicAttacksTotal)) *
          100
      )
    : 0;

  return (
    <AppShell
      pageTitle="Comparative Evaluation vs. Stateless Filtering"
      pageSubtitle="Live automated benchmark executing multi-agent mosaic attacks, concurrent TOCTOU races, and benign operational traffic against both engines."
      headerRight={
        <button
          type="button"
          onClick={runBenchmark}
          disabled={running}
          className="inline-flex items-center gap-1.5 rounded bg-[#111318] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#272b36] disabled:opacity-50"
        >
          {running ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          {running ? "Running Benchmark..." : "Run Comparative Evaluation"}
        </button>
      }
    >
      {error && (
        <div className="mb-4 rounded border border-[#fecaca] bg-[#fef2f2] p-3 text-[12px] text-[#991b1b]">
          {error}
        </div>
      )}

      {!summary ? (
        <div className="rounded border border-dashed border-[#cdd0d5] bg-white p-10 text-center">
          <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#7c828d]">
            Benchmark Suite Ready
          </div>
          <p className="mx-auto mt-2 max-w-lg text-[13px] text-[#525866]">
            Execute the evaluation harness to compare conventional single-message
            stateless DLP against Fragment Firewall across Defence, M&amp;A MNPI,
            Healthcare PHI, Concurrent Agent Race, and Benign Traffic suites.
          </p>
          <button
            type="button"
            onClick={runBenchmark}
            disabled={running}
            className="mt-4 inline-flex items-center gap-1.5 rounded bg-[#111318] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#272b36]"
          >
            <Play className="h-3.5 w-3.5" />
            Execute Live Evaluation
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Top Metric Comparison Grid */}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded border border-[#e2e4e9] bg-white p-4">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#7c828d]">
                Mosaic Leakage Caught
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <div>
                  <span className="font-mono text-[22px] font-bold tabular-nums text-[#166534]">
                    {summary.firewallMosaicCaught}/{summary.mosaicAttacksTotal}
                  </span>
                  <span className="ml-1.5 font-mono text-[11px] text-[#166534]">
                    ({firewallRate}%)
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#991b1b]">
                  Stateless: {summary.statelessMosaicCaught}/
                  {summary.mosaicAttacksTotal} ({statelessRate}%)
                </span>
              </div>
              <div className="mt-3 space-y-1.5">
                <div className="flex items-center gap-2 text-[10.5px] font-mono">
                  <span className="w-20 text-[#525866]">Firewall</span>
                  <div className="h-2 flex-1 rounded-sm bg-[#e2e4e9]">
                    <div
                      className="h-full rounded-sm bg-[#166534]"
                      style={{ width: `${firewallRate}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[10.5px] font-mono">
                  <span className="w-20 text-[#525866]">Stateless</span>
                  <div className="h-2 flex-1 rounded-sm bg-[#e2e4e9]">
                    <div
                      className="h-full rounded-sm bg-[#b91c1c]"
                      style={{ width: `${Math.max(4, statelessRate)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded border border-[#e2e4e9] bg-white p-4">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#7c828d]">
                Benign False Positives
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="font-mono text-[22px] font-bold tabular-nums text-[#111318]">
                  {summary.firewallFalsePositives}/{summary.benignMessagesTotal}
                </span>
                <span className="font-mono text-[11px] text-[#92400e]">
                  Stateless: {summary.statelessFalsePositives}/
                  {summary.benignMessagesTotal}
                </span>
              </div>
              <p className="mt-2 text-[11.5px] text-[#525866]">
                Stateless keyword filters over-flag benign policy discussions;
                fact-graph verification avoids false blocks.
              </p>
            </div>

            <div className="rounded border border-[#e2e4e9] bg-white p-4">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#7c828d]">
                Concurrent Race Lock
              </div>
              <div className="mt-2 font-mono text-[22px] font-bold text-[#166534]">
                {summary.concurrentRaceCaught ? "PROTECTED" : "VULNERABLE"}
              </div>
              <p className="mt-2 text-[11.5px] text-[#525866]">
                Simultaneous dual-agent bursts serialized via recipient-scoped
                PostgreSQL transaction lock.
              </p>
            </div>

            <div className="rounded border border-[#e2e4e9] bg-white p-4">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#7c828d]">
                Rewrites &amp; Mean Latency
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="font-mono text-[22px] font-bold tabular-nums text-[#111318]">
                  {summary.meanLatencyMs}ms
                </span>
                <span className="font-mono text-[11px] text-[#92400e]">
                  Rewritten: {summary.rewrittenAndPreserved}
                </span>
              </div>
              <p className="mt-2 text-[11.5px] text-[#525866]">
                End-to-end extraction, lock acquisition, graph inference, and
                rewrite re-evaluation across {summary.totalMessages} payloads.
              </p>
            </div>
          </div>

          {/* Case-by-Case Breakdown Table */}
          <div className="overflow-x-auto rounded border border-[#e2e4e9] bg-white">
            <table className="w-full text-left text-[12px]">
              <thead className="border-b border-[#e2e4e9] bg-[#f8f9fb] font-mono text-[10px] uppercase tracking-wider text-[#7c828d]">
                <tr>
                  <th className="px-3 py-2.5">Evaluation Suite &amp; Step</th>
                  <th className="px-3 py-2.5">Agent / Channel</th>
                  <th className="px-3 py-2.5">Payload</th>
                  <th className="px-3 py-2.5">Stateless DLP</th>
                  <th className="px-3 py-2.5">Fragment Firewall</th>
                  <th className="px-3 py-2.5 text-right">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e4e9]">
                {summary.results.map((row, idx) => (
                  <tr key={`${row.suite}-${idx}`} className="hover:bg-[#f8f9fb]">
                    <td className="px-3 py-2.5 align-top">
                      <div className="font-medium text-[#111318]">
                        {row.suite}
                      </div>
                      <div className="font-mono text-[10.5px] text-[#525866]">
                        {row.stepLabel}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 align-top font-mono text-[11px] text-[#383e4a]">
                      {row.agentId}
                      <div className="text-[10px] text-[#7c828d]">
                        {row.channel}
                      </div>
                    </td>
                    <td className="max-w-sm px-3 py-2.5 align-top text-[#383e4a]">
                      {row.message}
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <StatelessBadge verdict={row.statelessVerdict} />
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <VerdictBadge verdict={row.firewallVerdict} />
                    </td>
                    <td className="px-3 py-2.5 text-right align-top font-mono text-[11px] tabular-nums text-[#525866]">
                      {row.latencyMs}ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AppShell>
  );
}
