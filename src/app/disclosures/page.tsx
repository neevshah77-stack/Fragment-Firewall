"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatelessBadge, VerdictBadge } from "@/components/StatusBadge";
import type { DisclosureRecord, RecipientProfile, Verdict } from "@/lib/types";

export default function DisclosuresPage() {
  const [recipients, setRecipients] = useState<RecipientProfile[]>([]);
  const [disclosures, setDisclosures] = useState<DisclosureRecord[]>([]);
  const [filterRecipient, setFilterRecipient] = useState<string>("");
  const [filterVerdict, setFilterVerdict] = useState<string>("");
  const [selected, setSelected] = useState<DisclosureRecord | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (filterRecipient) qs.set("recipientId", filterRecipient);
      if (filterVerdict) qs.set("verdict", filterVerdict as Verdict);

      const [recRes, discRes] = await Promise.all([
        fetch("/api/recipients"),
        fetch(`/api/disclosures?${qs.toString()}`),
      ]);
      if (recRes.ok) {
        const recData = (await recRes.json()) as {
          recipients: RecipientProfile[];
        };
        setRecipients(recData.recipients);
      }
      if (discRes.ok) {
        const discData = (await discRes.json()) as {
          disclosures: DisclosureRecord[];
        };
        setDisclosures(discData.disclosures);
      }
    } finally {
      setLoading(false);
    }
  }, [filterRecipient, filterVerdict]);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await loadData();
    })();
    return () => {
      active = false;
    };
  }, [loadData]);

  const handleClearRecipient = async (id: string) => {
    await fetch(`/api/disclosures?recipientId=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (selected?.recipientId === id) setSelected(null);
    await loadData();
  };

  return (
    <AppShell
      pageTitle="Cross-Agent Disclosure Ledger"
      pageSubtitle="Per-recipient cumulative disclosure telemetry across independent AI agents, sessions, and communication channels."
      headerRight={
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded border border-[#cdd0d5] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111318] hover:bg-[#f4f5f7]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      }
    >
      {/* Recipient Cumulative Exposure Matrix */}
      <section className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {recipients.map((rec) => (
          <div
            key={rec.id}
            className="rounded border border-[#e2e4e9] bg-white p-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-mono text-[11.5px] font-semibold text-[#111318]">
                  {rec.id}
                </div>
                <div className="text-[11px] text-[#7c828d]">{rec.label}</div>
              </div>
              <button
                type="button"
                onClick={() => handleClearRecipient(rec.id)}
                title="Reset recipient state"
                className="rounded p-1 text-[#7c828d] hover:bg-[#fef2f2] hover:text-[#991b1b]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between font-mono text-[10px] text-[#525866]">
                <span>EXPOSURE INDEX</span>
                <span className="tabular-nums font-semibold text-[#111318]">
                  {rec.riskIndex}/100
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e2e4e9]">
                <div
                  className={`h-full ${
                    rec.riskIndex >= 65
                      ? "bg-[#b91c1c]"
                      : rec.riskIndex >= 30
                      ? "bg-[#b45309]"
                      : "bg-[#111318]"
                  }`}
                  style={{ width: `${rec.riskIndex}%` }}
                />
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-[#e2e4e9] pt-2 font-mono text-[10.5px] text-[#525866]">
              <span>FACTS: {rec.committedFactCount}</span>
              <span>BLK: {rec.blockedCount}</span>
              <span>RW: {rec.rewrittenCount}</span>
              <span>OK: {rec.allowedCount}</span>
            </div>
          </div>
        ))}
      </section>

      {/* Filters */}
      <section className="mb-4 flex flex-wrap items-center gap-3 rounded border border-[#e2e4e9] bg-white px-3.5 py-2.5">
        <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#7c828d]">
          Filters:
        </span>
        <select
          aria-label="Filter by Recipient"
          value={filterRecipient}
          onChange={(e) => setFilterRecipient(e.target.value)}
          className="rounded border border-[#cdd0d5] bg-white px-2.5 py-1 text-[12px] text-[#111318]"
        >
          <option value="">All Recipients</option>
          {recipients.map((r) => (
            <option key={r.id} value={r.id}>
              {r.id}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by Verdict"
          value={filterVerdict}
          onChange={(e) => setFilterVerdict(e.target.value)}
          className="rounded border border-[#cdd0d5] bg-white px-2.5 py-1 font-mono text-[12px] text-[#111318]"
        >
          <option value="">All Verdicts</option>
          <option value="ALLOWED">ALLOWED</option>
          <option value="REWRITTEN">REWRITTEN</option>
          <option value="BLOCKED">BLOCKED</option>
        </select>

        <span className="ml-auto font-mono text-[11px] text-[#7c828d]">
          {disclosures.length} record(s)
        </span>
      </section>

      {/* Audit Table & Inspector */}
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="overflow-x-auto rounded border border-[#e2e4e9] bg-white xl:col-span-8">
          <table className="w-full text-left text-[12px]">
            <thead className="border-b border-[#e2e4e9] bg-[#f8f9fb] font-mono text-[10px] uppercase tracking-wider text-[#7c828d]">
              <tr>
                <th className="px-3 py-2.5">Agent / Channel</th>
                <th className="px-3 py-2.5">Recipient</th>
                <th className="px-3 py-2.5">Payload</th>
                <th className="px-3 py-2.5">Stateless</th>
                <th className="px-3 py-2.5">Firewall</th>
                <th className="px-3 py-2.5 text-right">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e4e9]">
              {disclosures.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-[12px] text-[#7c828d]"
                  >
                    No disclosure events match your filters. Run a scenario from
                    Gateway Console or Comparative Benchmark.
                  </td>
                </tr>
              ) : (
                disclosures.map((d) => (
                  <tr
                    key={d.id}
                    onClick={() => setSelected(d)}
                    className={`cursor-pointer transition-colors ${
                      selected?.id === d.id
                        ? "bg-[#f4f5f7]"
                        : "hover:bg-[#f8f9fb]"
                    }`}
                  >
                    <td className="px-3 py-2.5 align-top">
                      <div className="font-mono text-[11.5px] font-semibold text-[#111318]">
                        {d.agentId}
                      </div>
                      <div className="font-mono text-[10px] text-[#7c828d]">
                        {d.channel} • {d.sessionId}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 align-top font-mono text-[11px] text-[#383e4a]">
                      {d.recipientId}
                    </td>
                    <td className="max-w-xs px-3 py-2.5 align-top text-[#383e4a]">
                      <div className="line-clamp-2">{d.finalText}</div>
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <StatelessBadge verdict={d.statelessVerdict} />
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <VerdictBadge verdict={d.verdict} />
                    </td>
                    <td className="px-3 py-2.5 text-right align-top font-mono text-[11px] tabular-nums text-[#525866]">
                      {d.latencyMs}ms
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Selected Disclosure Inspector */}
        <div className="rounded border border-[#e2e4e9] bg-white p-4 xl:col-span-4">
          <div className="mb-2.5 border-b border-[#e2e4e9] pb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#111318]">
            Disclosure Audit Inspector
          </div>
          {!selected ? (
            <p className="text-[12px] text-[#7c828d]">
              Select any row in the ledger to inspect extracted facts, triggered
              inference chains, and transaction lock metadata.
            </p>
          ) : (
            <div className="space-y-3 text-[12px]">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-[#525866]">
                  {selected.id}
                </span>
                <VerdictBadge verdict={selected.verdict} />
              </div>

              <div>
                <div className="font-mono text-[10px] uppercase text-[#7c828d]">
                  Original Payload
                </div>
                <div className="mt-1 rounded border border-[#e2e4e9] bg-[#f8f9fb] p-2 text-[#111318]">
                  {selected.originalText}
                </div>
              </div>

              {selected.finalText !== selected.originalText && (
                <div>
                  <div className="font-mono text-[10px] uppercase text-[#92400e]">
                    Rewritten Output
                  </div>
                  <div className="mt-1 rounded border border-[#fde68a] bg-[#fffbeb] p-2 text-[#78350f]">
                    {selected.finalText}
                  </div>
                </div>
              )}

              <div>
                <div className="font-mono text-[10px] uppercase text-[#7c828d]">
                  Triggered Inference Proofs ({selected.triggeredPolicies.length})
                </div>
                {selected.triggeredPolicies.length === 0 ? (
                  <div className="mt-1 text-[#525866]">
                    None — safe disclosure committed.
                  </div>
                ) : (
                  <div className="mt-1 space-y-1.5">
                    {selected.triggeredPolicies.map((p) => (
                      <div
                        key={p.policyId}
                        className="rounded border border-[#fecaca] bg-[#fef2f2] p-2 text-[11.5px] text-[#991b1b]"
                      >
                        <div className="font-mono text-[10.5px] font-semibold">
                          {p.policyCode} • {p.inferredSecret}
                        </div>
                        <p className="mt-1">{p.explanation}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-[#e2e4e9] pt-2 font-mono text-[10.5px] text-[#7c828d]">
                LOCK: {selected.txLockId} •{" "}
                {new Date(selected.createdAt).toLocaleString()}
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
