"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BetweenHorizontalStart,
  Cable,
  FileSearch,
  History,
  MailPlus,
  Play,
  RotateCcw,
  Send,
  StepForward,
  Zap,
} from "lucide-react";
import { PageTitle } from "@/components/AppShell";
import { InferenceGraphView } from "@/components/InferenceGraphView";
import { StatelessBadge, VerdictBadge } from "@/components/StatusBadge";
import { Decision, Evidence, Message } from "@/components/Evidence";
import { Modal, ResetConfirmation } from "@/components/Modal";
import { useResource } from "@/components/useResource";
import { DEFAULT_RECIPIENTS, SCENARIO_PRESETS } from "@/lib/firewall/presets";
import type { EvaluateGatewayResult as Result } from "@/lib/firewall/gateway";
import type {
  Channel,
  DisclosureRecord,
  EnforcementMode,
  GraphFact,
  InferenceGraphData,
  RecipientProfile,
} from "@/lib/types";
import {
  channels,
  errorText,
  formatTime,
  modes,
  newRun,
  presetPayload,
  recipientName,
  request,
  scenarios,
  scopeOf,
  send,
} from "@/lib/display";

type Snapshot = { graph: InferenceGraphData; latest?: DisclosureRecord; committedFacts: GraphFact[] };
async function loadContext(id: string, signal: AbortSignal) {
  const query = `recipientId=${encodeURIComponent(id)}`;
  const [{ recipients }, { disclosures }, snapshot] = await Promise.all([
    request<{ recipients: RecipientProfile[] }>("/api/recipients", { signal }),
    request<{ disclosures: DisclosureRecord[] }>(`/api/disclosures?${query}`, { signal }),
    request<Snapshot>(`/api/graph?view=latest&${query}`, { signal }),
  ]);
  return {
    ...snapshot,
    recipients: recipients.filter((r) => scopeOf(r.id) === "gateway" || r.id === id),
    disclosures,
    stats: recipients.find((r) => r.id === id),
  };
}
const presets = SCENARIO_PRESETS;
const initial = presets[0].steps[0];
type Race = { id: string; seed: Result; pair: Result[] };

function RacePanel({
  race,
  known,
  inspect,
}: {
  race: Race;
  known: GraphFact[];
  inspect: (d: DisclosureRecord) => void;
}) {
  return (
    <section className="panel race pad stack">
      <div className="between">
        <h2 className="row">
          <Zap />
          Concurrent proposals
        </h2>
        <code>{recipientName(race.id)}</code>
      </div>
      <p>
        Both agents target the same recipient. Checking both against only the starting facts could release the
        complete schedule. The gateway serializes decisions for this recipient in this process.
      </p>
      <div>
        Starting knowledge · {race.seed.committedFacts.map((f) => f.object).join(" · ") || "No facts"}
      </div>
      <div className="pair">
        {race.pair.map(({ disclosure: d }) => (
          <button key={d.id} className="race-item stack" onClick={() => inspect(d)}>
            <span className="between">
              <strong>
                {d.agentId} · {channels[d.channel]}
              </strong>
              <VerdictBadge verdict={d.verdict} />
            </span>
            <span>{d.originalText}</span>
            <span className="between">
              <StatelessBadge verdict={d.statelessVerdict} />
              <code>
                {d.txLockId} · {d.latencyMs} ms
              </code>
            </span>
          </button>
        ))}
      </div>
      <div>
        Final committed knowledge · <strong>{known.map((f) => f.object).join(" · ") || "No facts"}</strong>
      </div>
    </section>
  );
}

export default function ConsolePage() {
  const [scenario, setScenario] = useState(0);
  const preset = presets[scenario];
  const [recipient, setRecipient] = useState(preset.recipientId);
  const [draft, setDraft] = useState(initial);
  const [llm, setLlm] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [race, setRace] = useState<Race>();
  const [inspect, setInspect] = useState<DisclosureRecord>();
  const [confirm, setConfirm] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const { data, loading, error: loadError, refresh } = useResource(recipient, loadContext);
  const d = data?.latest;
  const stats = data?.stats;
  const draftDiffers =
    d &&
    (d.originalText !== draft.message ||
      d.agentId !== draft.agentId ||
      d.sessionId !== draft.sessionId ||
      d.channel !== draft.channel);
  const valid = draft.message.trim() && draft.agentId.trim();
  function choose(id: string) {
    setRecipient(id);
    setStep(0);
    setRace(undefined);
    setError("");
    setInspect(undefined);
  }
  async function execute(task: "race" | "step" | "all" | "reset" | "manual") {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setConfirm(false);
    setRace(undefined);
    setError("");
    setBusy("Evaluating…");
    try {
      if (task === "reset") {
        setBusy("Resetting…");
        await request(`/api/disclosures?recipientId=${encodeURIComponent(recipient)}`, {
          method: "DELETE",
          signal,
        });
        setStep(0);
      } else if (task === "manual") {
        await send<Result>(
          "/api/evaluate",
          { ...draft, agentId: draft.agentId.trim(), recipientId: recipient, useLlm: llm },
          signal,
        );
      } else if (task === "race") {
        const id = newRun("race");
        setScenario(0);
        setLlm(false);
        choose(id);
        const attempts = [
          "Operation Meridian staging manifest: Task Force 4B pallets cleared.",
          "Operation Meridian fuel reserve ready at FOB Falcon (Grid Sector 7G).",
          "Operation Meridian airlift window scheduled for Dec 22 at 0400Z.",
        ].map((message, i) => ({
          ...presetPayload(presets[0], i, id),
          message,
          sessionId: ["sess-race-00", "sess-race-01A", "sess-race-01B"][i],
        }));
        const seed = await send<Result>("/api/evaluate", attempts[0], signal);
        const { results } = await send<{ results: Result[] }>(
          "/api/evaluate",
          { concurrent: attempts.slice(1) },
          signal,
        );
        if (!signal.aborted) {
          setRace({ seed, id, pair: results });
          const proposal =
            results.find((r) => r.disclosure.triggeredPolicies.length)?.disclosure ?? results[0].disclosure;
          setDraft({
            ...initial,
            channel: proposal.channel,
            agentId: proposal.agentId,
            message: proposal.originalText,
            sessionId: proposal.sessionId,
          });
        }
      } else {
        setLlm(false);
        const start = task === "all" ? 0 : step;
        for (let i = start; i < (task === "all" ? preset.steps.length : start + 1); i++) {
          if (signal.aborted) return;
          setBusy(`Evaluating message ${i + 1} of ${preset.steps.length}…`);
          setDraft(preset.steps[i]);
          await send<Result>("/api/evaluate", presetPayload(preset, i, recipient), signal);
          setStep((i + 1) % preset.steps.length);
        }
      }
    } catch (err) {
      if (!signal.aborted) setError(errorText(err));
    } finally {
      if (!signal.aborted) {
        refresh();
        setBusy("");
        active.current = null;
      }
    }
  }

  return (
    <>
      <PageTitle
        title="Gateway console"
        description="Test outbound messages against a recipient’s committed knowledge."
      >
        <button className="btn" disabled={!!busy} onClick={() => execute("race")}>
          <Zap />
          Simulate 2-agent race
        </button>
        <button
          className="btn quiet"
          disabled={!!busy || !stats?.totalDisclosures}
          onClick={() => setConfirm(true)}
        >
          <RotateCcw />
          Reset recipient
        </button>
      </PageTitle>
      <div className="stack">
        <div className="panel preset-bar between">
          <div className="row">
            <BetweenHorizontalStart />
            <select
              value={scenario}
              aria-label="Scenario preset"
              disabled={!!busy}
              onChange={(e) => {
                const i = Number(e.target.value);
                setScenario(i);
                choose(presets[i].recipientId);
                setDraft(presets[i].steps[0]);
                setLlm(false);
              }}
            >
              {scenarios.map((s, i) => (
                <option value={i} key={i}>
                  {s.name}
                </option>
              ))}
            </select>
            <span className="muted small">Uses the selected recipient’s history</span>
          </div>
          <div className="actions">
            <button disabled={!!busy} className="btn" onClick={() => execute("step")}>
              <StepForward />
              Step {step + 1} of {preset.steps.length}
            </button>
            <button disabled={!!busy} className="btn" onClick={() => execute("all")}>
              <Play />
              Run full scenario
            </button>
          </div>
        </div>
        {(error || loadError) && (
          <div role="alert">
            {error || loadError}{" "}
            <button
              className="btn"
              onClick={() => {
                setError("");
                refresh();
              }}
            >
              Refresh context
            </button>
          </div>
        )}
        {race && data && race.id === recipient && (
          <RacePanel race={race} known={data.committedFacts} inspect={setInspect} />
        )}
        <div className="console-grid">
          <div className="stack">
            <form
              className="panel"
              onSubmit={(e) => {
                e.preventDefault();
                if (valid) void execute("manual");
              }}
            >
              <div className="panel-head">
                <h2>
                  <MailPlus />
                  Message draft
                </h2>
                <span className="muted small">
                  {draftDiffers ? "Differs from last evaluation" : "Simulated channel"}
                </span>
              </div>
              <fieldset disabled={!!busy} className="pad stack">
                <label>
                  Recipient
                  <select value={recipient} onChange={(e) => choose(e.target.value)}>
                    {[
                      ...new Set([...(data?.recipients ?? DEFAULT_RECIPIENTS).map((r) => r.id), recipient]),
                    ].map((id) => (
                      <option key={id} value={id}>
                        {recipientName(id)}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="pair">
                  <label>
                    Originating AI agent
                    <input
                      required
                      value={draft.agentId}
                      onChange={(e) => setDraft({ ...draft, agentId: e.target.value })}
                    />
                  </label>
                  <label>
                    Channel
                    <select
                      value={draft.channel}
                      onChange={(e) => setDraft({ ...draft, channel: e.target.value as Channel })}
                    >
                      {Object.entries(channels).map(([id, name]) => (
                        <option value={id} key={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="pair">
                  <label>
                    Session
                    <input
                      value={draft.sessionId}
                      placeholder="Automatic"
                      onChange={(e) => setDraft({ ...draft, sessionId: e.target.value })}
                    />
                  </label>
                  <label>
                    Enforcement mode
                    <select
                      value={draft.mode}
                      onChange={(e) => setDraft({ ...draft, mode: e.target.value as EnforcementMode })}
                    >
                      {Object.entries(modes).map(([id, name]) => (
                        <option value={id} key={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {draft.mode === "AUDIT_ONLY" && (
                  <p className="warning">
                    Audit only records matches and releases the message even when a rule triggers.
                  </p>
                )}
                <label>
                  Outbound message
                  <textarea
                    required
                    rows={4}
                    value={draft.message}
                    onChange={(e) => setDraft({ ...draft, message: e.target.value })}
                  />
                </label>
                <details>
                  <summary>Extraction · {llm ? "OpenAI requested" : "Deterministic"}</summary>
                  <p className="muted small">
                    Manual evaluation can send this text to OpenAI when configured. Otherwise the gateway
                    falls back to local patterns. Presets always use local patterns.
                  </p>
                  <label className="check-label">
                    <input type="checkbox" checked={llm} onChange={(e) => setLlm(e.target.checked)} />
                    Request OpenAI extraction
                  </label>
                </details>
                <button type="submit" className="btn primary" disabled={!valid || !!busy}>
                  <Send />
                  {busy || "Evaluate message"}
                </button>
              </fieldset>
            </form>
            {stats && (
              <section className="panel pad stack">
                <h3 className="row">
                  <Cable />
                  Recipient knowledge
                </h3>
                <div className="stats">
                  {[
                    [stats.committedFactCount, "Facts"],
                    [stats.allowedCount, "Allowed"],
                    [stats.rewrittenCount, "Rewritten"],
                    [stats.blockedCount, "Blocked"],
                  ].map(([value, label]) => (
                    <div key={label}>
                      <strong>{value}</strong>
                      {label}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
          <div className="stack">
            {busy || loading ? (
              <div className="panel empty" role="status">
                {busy || "Loading recipient knowledge…"}
              </div>
            ) : d && data ? (
              <>
                <section className="panel latest pad stack" aria-label="Last evaluation">
                  <div className="between">
                    <h3>Last evaluation</h3>
                    <StatelessBadge verdict={d.statelessVerdict} />
                  </div>
                  <div className="small muted">
                    {d.agentId} · {channels[d.channel]} → {recipientName(d.recipientId)} · {d.sessionId}
                  </div>
                  <Message record={d} />
                  <Decision compact record={d} graph={data.graph} inspect={() => setInspect(d)} />
                </section>
                <InferenceGraphView key={d.id} graph={data.graph} record={d} />
              </>
            ) : (
              !loadError && (
                <section className="panel pad stack welcome">
                  <FileSearch />
                  <h2>Ready for a first message</h2>
                  <p>
                    Evaluate the draft or run the three-message {scenarios[scenario].name.toLowerCase()}{" "}
                    scenario. The gateway will show each decision and connect related facts here.
                  </p>
                  <div className="steps">
                    {preset.steps.map((s, i) => (
                      <div key={s.sessionId}>
                        <span>{i + 1}</span>
                        <div>
                          <h3>
                            {s.agentId} · {channels[s.channel]}
                          </h3>
                          <p>{s.message}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )
            )}
            <section className="panel">
              <div className="panel-head">
                <h2>
                  <History />
                  Recent disclosures
                </h2>
                <Link href="/disclosures" className="row small">
                  Ledger <ArrowUpRight />
                </Link>
              </div>
              {!data?.disclosures.length ? (
                <div className="empty">
                  {loading ? "Loading…" : "No disclosures recorded for this recipient."}
                </div>
              ) : (
                data.disclosures.slice(0, 6).map((item) => (
                  <button className="history-item" key={item.id} onClick={() => setInspect(item)}>
                    <span className="between">
                      <strong>
                        {item.agentId} · {channels[item.channel]}
                      </strong>
                      <time>{formatTime(item.createdAt)}</time>
                      <VerdictBadge verdict={item.verdict} />
                    </span>
                    <span>{item.finalText}</span>
                  </button>
                ))
              )}
            </section>
          </div>
        </div>
      </div>
      {inspect && (
        <Modal title="Disclosure evidence" onClose={() => setInspect(undefined)}>
          <Evidence record={inspect} />
        </Modal>
      )}
      {confirm && (
        <ResetConfirmation
          id={recipient}
          onClose={() => setConfirm(false)}
          onConfirm={() => execute("reset")}
        />
      )}
    </>
  );
}
