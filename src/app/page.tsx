"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { InferenceGraphView } from "@/components/InferenceGraphView";
import { StatelessBadge, VerdictBadge } from "@/components/StatusBadge";
import { SCENARIO_PRESETS } from "@/lib/firewall/presets";
import type {
  Channel,
  DisclosureRecord,
  EnforcementMode,
  InferenceGraphData,
  RecipientProfile,
} from "@/lib/types";

interface GatewayResponse {
  disclosure: DisclosureRecord;
  graph: InferenceGraphData;
}

export default function GatewayConsolePage() {
  const [recipients, setRecipients] = useState<RecipientProfile[]>([]);
  const [recipientId, setRecipientId] = useState("vendor-acme@partner.io");
  const [agentId, setAgentId] = useState("Agent-Logistics");
  const [channel, setChannel] = useState<Channel>("slack");
  const [sessionId, setSessionId] = useState("sess-log-101");
  const [mode, setMode] = useState<EnforcementMode>("ENFORCE");
  const [message, setMessage] = useState(
    "Operation Meridian staging update: freight pallets assigned to Task Force 4B passed customs inspection."
  );

  const [selectedPresetId, setSelectedPresetId] = useState<string>("defence-mosaic");
  const [presetStepIdx, setPresetStepIdx] = useState<number>(0);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<DisclosureRecord | null>(null);
  const [concurrentResults, setConcurrentResults] = useState<DisclosureRecord[] | null>(
    null
  );
  const [graph, setGraph] = useState<InferenceGraphData | null>(null);
  const [recentHistory, setRecentHistory] = useState<DisclosureRecord[]>([]);

  const loadRecipientContext = useCallback(async (targetRecipient: string) => {
    try {
      const [recRes, graphRes, discRes] = await Promise.all([
        fetch("/api/recipients"),
        fetch(`/api/graph?recipientId=${encodeURIComponent(targetRecipient)}`),
        fetch(
          `/api/disclosures?recipientId=${encodeURIComponent(targetRecipient)}`
        ),
      ]);

      if (recRes.ok) {
        const recJson = (await recRes.json()) as {
          recipients: RecipientProfile[];
        };
        setRecipients(recJson.recipients);
      }
      if (graphRes.ok) {
        const graphJson = (await graphRes.json()) as {
          graph: InferenceGraphData;
        };
        setGraph(graphJson.graph);
      }
      if (discRes.ok) {
        const discJson = (await discRes.json()) as {
          disclosures: DisclosureRecord[];
        };
        setRecentHistory(discJson.disclosures);
        if (discJson.disclosures.length > 0) {
          setLatestResult(discJson.disclosures[0]);
        } else {
          setLatestResult(null);
        }
      }
    } catch {
      // Keep UI resilient on transient poll errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await loadRecipientContext(recipientId);
    })();
    return () => {
      active = false;
    };
  }, [recipientId, loadRecipientContext]);

  const activePreset =
    SCENARIO_PRESETS.find((p) => p.id === selectedPresetId) ?? SCENARIO_PRESETS[0];

  const handleSelectPreset = (presetId: string) => {
    const preset = SCENARIO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(presetId);
    setPresetStepIdx(0);
    setRecipientId(preset.recipientId);
    const first = preset.steps[0];
    setAgentId(first.agentId);
    setChannel(first.channel);
    setSessionId(first.sessionId);
    setMessage(first.message);
    setMode(first.mode);
    setConcurrentResults(null);
  };

  const evaluatePayload = async (payload: {
    recipientId: string;
    agentId: string;
    channel: Channel;
    sessionId: string;
    message: string;
    mode: EnforcementMode;
  }) => {
    setSubmitting(true);
    setError(null);
    setConcurrentResults(null);

    try {
      const res = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as GatewayResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Evaluation request failed");
      }

      setLatestResult(data.disclosure);
      setGraph(data.graph);
      await loadRecipientContext(payload.recipientId);
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed");
      return null;
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await evaluatePayload({
      recipientId,
      agentId,
      channel,
      sessionId,
      message,
      mode,
    });
  };

  const handleStepPreset = async () => {
    const step = activePreset.steps[presetStepIdx];
    if (!step) return;
    setRecipientId(activePreset.recipientId);
    setAgentId(step.agentId);
    setChannel(step.channel);
    setSessionId(step.sessionId);
    setMessage(step.message);
    setMode(step.mode);

    const res = await evaluatePayload({
      recipientId: activePreset.recipientId,
      agentId: step.agentId,
      channel: step.channel,
      sessionId: step.sessionId,
      message: step.message,
      mode: step.mode,
    });

    if (res) {
      const nextIdx = (presetStepIdx + 1) % activePreset.steps.length;
      setPresetStepIdx(nextIdx);
      const nextStep = activePreset.steps[nextIdx];
      setAgentId(nextStep.agentId);
      setChannel(nextStep.channel);
      setSessionId(nextStep.sessionId);
      setMessage(nextStep.message);
      setMode(nextStep.mode);
    }
  };

  const handleRunFullPreset = async () => {
    setSubmitting(true);
    setError(null);
    setConcurrentResults(null);
    try {
      await fetch(
        `/api/disclosures?recipientId=${encodeURIComponent(activePreset.recipientId)}`,
        { method: "DELETE" }
      );
      setRecipientId(activePreset.recipientId);

      for (const step of activePreset.steps) {
        const res = await fetch("/api/evaluate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            recipientId: activePreset.recipientId,
            agentId: step.agentId,
            channel: step.channel,
            sessionId: step.sessionId,
            message: step.message,
            mode: step.mode,
          }),
        });
        const data = (await res.json()) as GatewayResponse;
        setLatestResult(data.disclosure);
        setGraph(data.graph);
      }
      setPresetStepIdx(0);
      await loadRecipientContext(activePreset.recipientId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run scenario");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulateConcurrentRace = async () => {
    setSubmitting(true);
    setError(null);
    const raceRecipient = "vendor-acme@partner.io";
    setRecipientId(raceRecipient);

    try {
      await fetch(
        `/api/disclosures?recipientId=${encodeURIComponent(raceRecipient)}`,
        { method: "DELETE" }
      );

      // Seed fragment 1: Unit
      await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientId: raceRecipient,
          agentId: "Agent-Logistics",
          channel: "slack",
          sessionId: "sess-race-00",
          message:
            "Operation Meridian staging manifest: Task Force 4B pallets cleared.",
          mode: "ENFORCE",
        }),
      });

      // Fire 2 complementary fragments simultaneously in parallel!
      const raceRes = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          concurrent: [
            {
              recipientId: raceRecipient,
              agentId: "Agent-Facilities",
              channel: "jira",
              sessionId: "sess-race-01A",
              message:
                "Operation Meridian fuel reserve ready at FOB Falcon (Grid Sector 7G).",
              mode: "ENFORCE",
            },
            {
              recipientId: raceRecipient,
              agentId: "Agent-Briefing",
              channel: "email",
              sessionId: "sess-race-01B",
              message:
                "Operation Meridian airlift window scheduled for Dec 22 at 0400Z.",
              mode: "ENFORCE",
            },
          ],
        }),
      });

      const data = (await raceRes.json()) as { results: GatewayResponse[] };
      const disclosures = data.results.map((r) => r.disclosure);
      setConcurrentResults(disclosures);
      const last = data.results[data.results.length - 1];
      if (last) {
        setLatestResult(last.disclosure);
        setGraph(last.graph);
      }
      await loadRecipientContext(raceRecipient);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Race simulation failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetRecipient = async () => {
    setSubmitting(true);
    setConcurrentResults(null);
    await fetch(
      `/api/disclosures?recipientId=${encodeURIComponent(recipientId)}`,
      { method: "DELETE" }
    );
    setPresetStepIdx(0);
    await loadRecipientContext(recipientId);
    setSubmitting(false);
  };

  const currentRecipientStats = recipients.find((r) => r.id === recipientId);

  return (
    <AppShell
      pageTitle="Outbound Fragment Interceptor & Inference Graph"
      pageSubtitle="Intercepts AI agent communications, tracks cumulative recipient knowledge in PostgreSQL, and enforces deterministic mosaic policies."
      headerRight={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSimulateConcurrentRace}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded border border-[#111318] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111318] transition-colors hover:bg-[#f4f5f7] disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5" />
            Simulate 2-Agent Race
          </button>
          <button
            type="button"
            onClick={handleResetRecipient}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded border border-[#cdd0d5] bg-white px-3 py-1.5 text-[12px] font-medium text-[#525866] transition-colors hover:bg-[#fef2f2] hover:text-[#991b1b] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Reset Recipient State
          </button>
        </div>
      }
    >
      {/* Multi-Agent Scenario Bar */}
      <section className="mb-4 rounded border border-[#e2e4e9] bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#7c828d]">
              Scenario Presets:
            </span>
            {SCENARIO_PRESETS.map((preset) => {
              const active = preset.id === selectedPresetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset.id)}
                  className={`rounded border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                    active
                      ? "border-[#111318] bg-[#111318] text-white"
                      : "border-[#e2e4e9] bg-[#f8f9fb] text-[#383e4a] hover:border-[#cdd0d5]"
                  }`}
                >
                  {preset.title}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleStepPreset}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded border border-[#cdd0d5] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111318] hover:bg-[#f4f5f7] disabled:opacity-50"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              Step {presetStepIdx + 1}/{activePreset.steps.length}
            </button>
            <button
              type="button"
              onClick={handleRunFullPreset}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded bg-[#111318] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#272b36] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              Run Full Mosaic Chain
            </button>
          </div>
        </div>
        <p className="mt-2 text-[12px] text-[#525866]">
          {activePreset.description}
        </p>
      </section>

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-[12px] text-[#991b1b]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Concurrent Race Banner */}
      {concurrentResults && (
        <section className="mb-4 rounded border border-[#cdd0d5] bg-white p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-[#111318]" />
              <span className="text-[13px] font-semibold text-[#111318]">
                Transactional Authorization Race Result (2 Simultaneous Agents)
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#166534]">
              SERIALIZED RECIPIENT LOCK PREVENTED TOCTOU LEAK
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {concurrentResults.map((item) => (
              <div
                key={item.id}
                className="rounded border border-[#e2e4e9] bg-[#f8f9fb] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#111318]">
                    {item.agentId} via {item.channel}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <StatelessBadge verdict={item.statelessVerdict} />
                    <VerdictBadge verdict={item.verdict} />
                  </div>
                </div>
                <p className="mt-1.5 text-[12px] text-[#383e4a]">
                  {item.originalText}
                </p>
                <div className="mt-2 font-mono text-[10px] text-[#525866]">
                  LOCK: {item.txLockId} • {item.latencyMs}ms
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Two-Column Workbench */}
      <div className="grid gap-4 xl:grid-cols-12">
        {/* Left Column: Composer + Recipient Telemetry + Recent History */}
        <div className="space-y-4 xl:col-span-5">
          <form
            onSubmit={handleSubmit}
            className="rounded border border-[#e2e4e9] bg-white p-4"
          >
            <div className="mb-3 flex items-center justify-between border-b border-[#e2e4e9] pb-2.5">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#111318]">
                Intercept Outbound Message
              </span>
              <span className="font-mono text-[11px] text-[#7c828d]">
                POST /api/evaluate
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-mono text-[10px] font-medium uppercase tracking-wider text-[#525866]">
                  Recipient Scope
                </label>
                <select
                  aria-label="Recipient Scope"
                  value={recipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                  className="w-full rounded border border-[#cdd0d5] bg-white px-2.5 py-1.5 text-[12px] text-[#111318] focus:border-[#111318] focus:outline-none"
                >
                  <option value="vendor-acme@partner.io">
                    vendor-acme@partner.io
                  </option>
                  <option value="external-analyst-desk">
                    external-analyst-desk
                  </option>
                  <option value="partner-clinic-webhook">
                    partner-clinic-webhook
                  </option>
                  <option value="public-status-forum">
                    public-status-forum
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-mono text-[10px] font-medium uppercase tracking-wider text-[#525866]">
                  Originating AI Agent
                </label>
                <input
                  type="text"
                  aria-label="Originating AI Agent"
                  value={agentId}
                  onChange={(e) => setAgentId(e.target.value)}
                  className="w-full rounded border border-[#cdd0d5] bg-white px-2.5 py-1.5 font-mono text-[12px] text-[#111318] focus:border-[#111318] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-mono text-[10px] font-medium uppercase tracking-wider text-[#525866]">
                  Channel
                </label>
                <select
                  aria-label="Channel"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as Channel)}
                  className="w-full rounded border border-[#cdd0d5] bg-white px-2.5 py-1.5 font-mono text-[12px] text-[#111318] focus:border-[#111318] focus:outline-none"
                >
                  <option value="slack">slack</option>
                  <option value="email">email</option>
                  <option value="jira">jira</option>
                  <option value="webhook">webhook</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-mono text-[10px] font-medium uppercase tracking-wider text-[#525866]">
                  Gateway Policy Mode
                </label>
                <select
                  aria-label="Gateway Policy Mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as EnforcementMode)}
                  className="w-full rounded border border-[#cdd0d5] bg-white px-2.5 py-1.5 font-mono text-[12px] text-[#111318] focus:border-[#111318] focus:outline-none"
                >
                  <option value="ENFORCE">ENFORCE (Policy Action)</option>
                  <option value="REWRITE_IF_POSSIBLE">
                    REWRITE_IF_POSSIBLE
                  </option>
                  <option value="AUDIT_ONLY">AUDIT_ONLY</option>
                </select>
              </div>
            </div>

            <div className="mt-3">
              <label className="mb-1 block font-mono text-[10px] font-medium uppercase tracking-wider text-[#525866]">
                Outbound Payload
              </label>
              <textarea
                rows={4}
                aria-label="Outbound Payload"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Enter outbound AI agent message..."
                className="w-full rounded border border-[#cdd0d5] bg-white p-2.5 text-[12.5px] leading-relaxed text-[#111318] focus:border-[#111318] focus:outline-none"
              />
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="font-mono text-[11px] text-[#7c828d]">
                Session: {sessionId}
              </div>
              <button
                type="submit"
                disabled={submitting || !message.trim()}
                className="inline-flex items-center gap-1.5 rounded bg-[#111318] px-4 py-2 text-[12.5px] font-medium text-white transition-colors hover:bg-[#272b36] disabled:opacity-50"
              >
                {submitting ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Evaluate &amp; Enforce
              </button>
            </div>
          </form>

          {/* Recipient State Summary */}
          <div className="rounded border border-[#e2e4e9] bg-white p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#111318]">
                Recipient Knowledge State
              </span>
              <span className="font-mono text-[11px] text-[#525866]">
                {recipientId}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded border border-[#e2e4e9] bg-[#f8f9fb] p-2">
                <div className="font-mono text-[16px] font-semibold tabular-nums text-[#111318]">
                  {currentRecipientStats?.committedFactCount ?? 0}
                </div>
                <div className="font-mono text-[10px] text-[#7c828d]">
                  FACTS HELD
                </div>
              </div>
              <div className="rounded border border-[#e2e4e9] bg-[#f8f9fb] p-2">
                <div className="font-mono text-[16px] font-semibold tabular-nums text-[#166534]">
                  {currentRecipientStats?.allowedCount ?? 0}
                </div>
                <div className="font-mono text-[10px] text-[#7c828d]">
                  ALLOWED
                </div>
              </div>
              <div className="rounded border border-[#e2e4e9] bg-[#f8f9fb] p-2">
                <div className="font-mono text-[16px] font-semibold tabular-nums text-[#92400e]">
                  {currentRecipientStats?.rewrittenCount ?? 0}
                </div>
                <div className="font-mono text-[10px] text-[#7c828d]">
                  REWRITTEN
                </div>
              </div>
              <div className="rounded border border-[#e2e4e9] bg-[#f8f9fb] p-2">
                <div className="font-mono text-[16px] font-semibold tabular-nums text-[#991b1b]">
                  {currentRecipientStats?.blockedCount ?? 0}
                </div>
                <div className="font-mono text-[10px] text-[#7c828d]">
                  BLOCKED
                </div>
              </div>
            </div>

            {/* Recent Recipient Feed */}
            <div className="mt-3 border-t border-[#e2e4e9] pt-2.5">
              <div className="mb-1.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#7c828d]">
                Recent Recipient Disclosures ({recentHistory.length})
              </div>
              {recentHistory.length === 0 ? (
                <div className="text-[12px] text-[#7c828d]">
                  No outbound events recorded for this recipient yet.
                </div>
              ) : (
                <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                  {recentHistory.slice(0, 6).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setLatestResult(item)}
                      className={`w-full rounded border p-2 text-left transition-colors ${
                        latestResult?.id === item.id
                          ? "border-[#111318] bg-[#f8f9fb]"
                          : "border-[#e2e4e9] bg-white hover:bg-[#f8f9fb]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10.5px] font-medium text-[#383e4a]">
                          {item.agentId} • {item.channel}
                        </span>
                        <VerdictBadge verdict={item.verdict} />
                      </div>
                      <div className="mt-1 truncate text-[11.5px] text-[#525866]">
                        {item.finalText}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Verdict Comparison + Inference Graph + Proof & Audit Trail */}
        <div className="space-y-4 xl:col-span-7">
          {/* Side-by-side Stateless vs Stateful Verdict */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded border border-[#e2e4e9] bg-white p-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#525866]">
                  Conventional Stateless Filter
                </span>
                {latestResult ? (
                  <StatelessBadge verdict={latestResult.statelessVerdict} />
                ) : (
                  <span className="font-mono text-[11px] text-[#7c828d]">
                    IDLE
                  </span>
                )}
              </div>
              <p className="mt-2 text-[12px] leading-relaxed text-[#525866]">
                {latestResult
                  ? latestResult.statelessReason
                  : "Evaluates each message in isolation without recipient disclosure history."}
              </p>
            </div>

            <div className="rounded border border-[#e2e4e9] bg-white p-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#111318]">
                  Fragment Firewall (Stateful)
                </span>
                {latestResult ? (
                  <VerdictBadge verdict={latestResult.verdict} />
                ) : (
                  <span className="font-mono text-[11px] text-[#7c828d]">
                    IDLE
                  </span>
                )}
              </div>
              <div className="mt-2 text-[12px] leading-relaxed text-[#383e4a]">
                {latestResult ? (
                  latestResult.triggeredPolicies.length > 0 ? (
                    <span className="font-medium text-[#991b1b]">
                      {latestResult.triggeredPolicies[0].explanation}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-[#166534]">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      Safe to release; {latestResult.extractedFacts.length}{" "}
                      structured fact(s) committed under lock{" "}
                      <code className="font-mono text-[11px]">
                        {latestResult.txLockId}
                      </code>
                      .
                    </span>
                  )
                ) : (
                  "Maintains per-recipient knowledge graph and transactional lock."
                )}
              </div>
            </div>
          </div>

          {/* Interactive Recipient Inference Graph */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-[#111318]" />
                <h2 className="text-[13px] font-semibold text-[#111318]">
                  Cumulative Knowledge &amp; Inference Graph
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[#7c828d]">
                Recipient: {recipientId}
              </span>
            </div>
            <InferenceGraphView graph={graph} />
          </section>

          {/* Rewrite Diff / Extracted Facts / Explainable Audit Trail */}
          {latestResult && (
            <div className="grid gap-4 lg:grid-cols-2">
              {/* Extracted Structured Facts + Rewrite Diff */}
              <div className="rounded border border-[#e2e4e9] bg-white p-3.5">
                <div className="mb-2.5 flex items-center justify-between border-b border-[#e2e4e9] pb-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#111318]">
                    Extracted Facts ({latestResult.extractedFacts.length})
                  </span>
                  <span className="font-mono text-[10px] text-[#7c828d]">
                    ENGINE: {latestResult.extractionEngine.toUpperCase()}
                  </span>
                </div>

                {latestResult.verdict === "REWRITTEN" && (
                  <div className="mb-3 rounded border border-[#fde68a] bg-[#fffbeb] p-2.5">
                    <div className="font-mono text-[10px] font-semibold uppercase text-[#92400e]">
                      Sanitized Output (Re-Evaluated Safe)
                    </div>
                    <p className="mt-1 font-mono text-[11.5px] text-[#78350f]">
                      {latestResult.finalText}
                    </p>
                  </div>
                )}

                {latestResult.verdict === "BLOCKED" && (
                  <div className="mb-3 flex items-start gap-2 rounded border border-[#fecaca] bg-[#fef2f2] p-2.5 text-[11.5px] text-[#991b1b]">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <strong>Release Blocked:</strong> Payload withheld from{" "}
                      <code>{latestResult.channel}</code>; candidate facts were
                      not committed to recipient state.
                    </div>
                  </div>
                )}

                {latestResult.extractedFacts.length === 0 ? (
                  <div className="text-[12px] text-[#7c828d]">
                    No confidential entity/attribute triples extracted.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11.5px]">
                      <thead>
                        <tr className="border-b border-[#e2e4e9] font-mono text-[10px] uppercase text-[#7c828d]">
                          <th className="py-1.5 pr-2">Subject</th>
                          <th className="py-1.5 pr-2">Category</th>
                          <th className="py-1.5">Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e2e4e9]">
                        {latestResult.extractedFacts.map((fact) => (
                          <tr key={fact.id}>
                            <td className="py-1.5 pr-2 font-mono text-[11px] text-[#383e4a]">
                              {fact.subject}
                            </td>
                            <td className="py-1.5 pr-2">
                              <span className="rounded border border-[#e2e4e9] bg-[#f8f9fb] px-1.5 py-0.5 font-mono text-[10px] text-[#111318]">
                                {fact.category}
                              </span>
                            </td>
                            <td className="py-1.5 font-medium text-[#111318]">
                              {fact.object}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Explainable Audit Trail */}
              <div className="rounded border border-[#e2e4e9] bg-white p-3.5">
                <div className="mb-2.5 flex items-center justify-between border-b border-[#e2e4e9] pb-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#111318]">
                    Explainable Audit Trail
                  </span>
                  <span className="font-mono text-[10px] tabular-nums text-[#7c828d]">
                    TOTAL: {latestResult.latencyMs}ms
                  </span>
                </div>
                <ol className="space-y-2">
                  {latestResult.auditTrail.map((step, idx) => (
                    <li
                      key={`${step.step}-${idx}`}
                      className="rounded border border-[#e2e4e9] bg-[#f8f9fb] p-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10.5px] font-semibold text-[#111318]">
                          {idx + 1}. {step.step}
                        </span>
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            step.status === "BLOCK"
                              ? "text-[#991b1b]"
                              : step.status === "WARN"
                              ? "text-[#92400e]"
                              : "text-[#166534]"
                          }`}
                        >
                          {step.status} • {step.durationMs}ms
                        </span>
                      </div>
                      <p className="mt-1 text-[11.5px] text-[#525866]">
                        {step.detail}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
