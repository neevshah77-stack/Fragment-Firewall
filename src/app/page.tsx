"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BadgeDollarSign,
  BriefcaseBusiness,
  Building2,
  Check,
  ChevronDown,
  ChevronsRight,
  CircleDotDashed,
  Clock3,
  Crosshair,
  Database,
  FileText,
  Fingerprint,
  GitBranch,
  Headset,
  Landmark,
  LockKeyhole,
  Mail,
  MapPin,
  Network,
  Pause,
  Play,
  Radio,
  RotateCcw,
  RotateCw,
  Scale,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  StepForward,
  Truck,
  Users,
  Warehouse,
  Webhook,
  type LucideIcon,
} from "lucide-react";
import { DEFAULT_RECIPIENTS, SCENARIO_PRESETS } from "@/lib/firewall/presets";
import { category, channels, scenarios, sentence } from "@/lib/display";
import type { Channel, DisclosureRecord, FactCategory, ScenarioPreset } from "@/lib/types";
import type { EvaluateGatewayResult as Result } from "@/lib/firewall/gateway";
import { Boundary } from "@/components/Boundary";
import { Comparison } from "@/components/Comparison";
import { Decision, Evidence, Highlight, Message } from "@/components/Evidence";
import { InferenceGraphView } from "@/components/InferenceGraphView";
import { Modal } from "@/components/Modal";
import { verdictIcons } from "@/components/StatusBadge";
import { usePlayback } from "@/components/usePlayback";

const agentIcons = [
  [Truck, Warehouse, Radio],
  [BriefcaseBusiness, Landmark, Scale],
  [Server, ShieldAlert, Headset],
];
const scenarioIcons = [Crosshair, Landmark, Fingerprint];
const factIcons: Partial<Record<FactCategory, LucideIcon>> = {
  unit: Users,
  location: MapPin,
  temporal: Clock3,
  company: Building2,
  valuation: BadgeDollarSign,
  deal_stage: FileText,
  asset: Server,
  vulnerability: ShieldAlert,
  attack_vector: Network,
};
function ChannelIcon({ channel }: { channel: Channel }) {
  if (channel === "email") return <Mail />;
  if (channel === "webhook") return <Webhook />;
  if (channel === "jira")
    return (
      <svg viewBox="0 0 24 24" fill="#529aff">
        <path d="M8 2h14v14c-3 0-5-2-5-5V7h-4C10 7 8 5 8 2Z" />
        <path d="M3 7h13v13c-3 0-5-2-5-5v-3H8c-3 0-5-2-5-5Z" opacity=".82" />
        <path d="M1 13h9v9c-5 0-9-4-9-9Z" opacity=".7" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24">
      {["#36c5f0", "#2eb67d", "#ecb22e", "#e64579"].map((color, i) => (
        <g fill={color} key={color} transform={`rotate(${i * 90} 12 12)`}>
          <rect x="1" y="6.5" width="10.3" height="4.6" rx="2.3" />
          <path d="M11.3 5.3H9A2.3 2.3 0 1 1 11.3 3Z" />
        </g>
      ))}
    </svg>
  );
}
function Source({
  step,
  record,
  proposal,
  Icon,
  active,
  inspect,
}: {
  step: ScenarioPreset["steps"][number];
  proposal?: DisclosureRecord;
  record?: DisclosureRecord;
  Icon: LucideIcon;
  active: boolean;
  inspect: () => void;
}) {
  const State = record ? verdictIcons[record.verdict] : CircleDotDashed;
  const analysis = record ?? proposal;
  const spans =
    analysis?.extractedFacts.filter(
      (f) =>
        !analysis.triggeredPolicies.length ||
        analysis.triggeredPolicies.some((p) => p.newFactIds.includes(f.id)),
    ) ?? [];
  return (
    <button
      className={`agent ${active ? "active" : ""} ${record?.verdict ?? ""}`}
      disabled={!record}
      onClick={inspect}
      title={record ? "Inspect this message" : undefined}
    >
      <span className="agent-header">
        <span className="avatar">
          <Icon />
        </span>
        <strong>{step.agentId.replace("Agent-", "")} agent</strong>
        <span className="channel">
          <ChannelIcon channel={step.channel} />
          {channels[step.channel]}
        </span>
        {(record || active) && <State className="agent-state" aria-label={record?.verdict ?? "Evaluating"} />}
      </span>
      <span className="agent-copy">
        <Highlight text={step.message} spans={spans.map((f) => f.spanText)} />
      </span>
    </button>
  );
}

function Memory({ preset, index, results }: { preset: ScenarioPreset; index: number; results: Result[] }) {
  const recipient = DEFAULT_RECIPIENTS.find((r) => r.id === preset.recipientId);
  const known = results.flatMap((r) => r.committedFacts);
  const rows = [...new Set<FactCategory>([...scenarios[index].categories, ...known.map((f) => f.category)])];
  return (
    <section className="recipient">
      <div className="recipient-title">
        <span className="avatar">
          <Building2 />
        </span>
        <div>
          <span>External recipient</span>
          <h2>{recipient?.label}</h2>
        </div>
      </div>
      <div className="memory" data-testid="recipient-memory">
        <h3>
          <Database />
          Recipient knowledge
        </h3>
        {rows.map((cat) => {
          const values = [...new Set(known.filter((f) => f.category === cat).map((f) => f.object))];
          const withheld = results.find(
            (r) =>
              r.disclosure.verdict !== "ALLOWED" &&
              r.disclosure.extractedFacts.some((f) => f.category === cat),
          );
          const Icon = factIcons[cat] ?? GitBranch;
          return (
            <div
              className={`memory-fact ${values.length ? "ALLOWED" : (withheld?.disclosure.verdict ?? "")}`}
              key={cat}
            >
              <Icon />
              <div>
                <span>{category(cat)}</span>
                {values.length ? (
                  <strong>{values.join(" · ")}</strong>
                ) : withheld ? (
                  <strong>{withheld.disclosure.verdict === "BLOCKED" ? "Withheld" : "Redacted"}</strong>
                ) : (
                  <span>Unknown</span>
                )}
              </div>
              {values.length ? <Check /> : withheld ? <LockKeyhole /> : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Flow({
  index,
  results,
  pending,
  preview,
  inspect,
}: {
  index: number;
  preview?: Result;
  results: Result[];
  pending: boolean;
  inspect: (n: number) => void;
}) {
  const preset = SCENARIO_PRESETS[index];
  const latest = results.at(-1)?.disclosure;
  const verdict = pending ? undefined : latest?.verdict;
  return (
    <div className="flow">
      <div className="sources">
        {preset.steps.map((step, i) => (
          <Source
            key={step.sessionId}
            Icon={agentIcons[index][i]}
            step={step}
            record={results[i]?.disclosure}
            proposal={i === results.length ? preview?.disclosure : undefined}
            active={pending && results.length === i}
            inspect={() => inspect(i)}
          />
        ))}
      </div>
      <div className="routing">
        <svg
          className="routes"
          viewBox="0 0 500 360"
          preserveAspectRatio="none"
          fill="none"
          aria-hidden="true"
        >
          {[
            "M0 56 H62 C120 56 98 158 176 158 H250",
            "M0 180 H250",
            "M0 304 H62 C120 304 98 202 176 202 H250",
          ].map((d, i) => (
            <g
              key={i}
              className={
                pending && i === results.length ? "incoming" : (results[i]?.disclosure.verdict ?? "")
              }
            >
              <path d={d} />
              <path className="tracer" pathLength={1} d={d} />
              <circle cx={3} cy={56 + 124 * i} r="4" />
            </g>
          ))}
          <g key={results.length} className={`outgoing ${verdict ?? ""}`}>
            <path d="M250 180H497" />
            <path className="tracer" pathLength={1} d="M250 180H497" />
            <path d="m482 173 10 7-10 7" />
          </g>
        </svg>
        <Boundary verdict={verdict} active={pending} />
        <div className={`gateway-label ${verdict ?? ""}`}>
          <h2>Fragment Firewall</h2>
          <span>
            {pending
              ? "Checking message…"
              : verdict === "BLOCKED"
                ? "Stopped at gateway"
                : verdict === "REWRITTEN"
                  ? "Rewrite released"
                  : verdict === "ALLOWED"
                    ? "Message released"
                    : "Stateful gateway"}
          </span>
        </div>
      </div>
      <Memory preset={preset} index={index} results={results} />
    </div>
  );
}

export default function DemoPage() {
  const [index, setIndex] = useState(0);
  const [restart, setRestart] = useState(0);
  return (
    <Guided
      key={`${index}-${restart}`}
      index={index}
      onSelect={setIndex}
      restart={() => setRestart((x) => x + 1)}
    />
  );
}

function Guided({
  index,
  onSelect,
  restart,
}: {
  index: number;
  onSelect: (i: number) => void;
  restart: () => void;
}) {
  const preset = SCENARIO_PRESETS[index];
  const { results, preview, mode, pending, playing, complete, error, advance, pause, reset } =
    usePlayback(preset);
  const [inspect, setInspect] = useState<number | null>(null);
  const selected = inspect === null ? null : results[inspect];
  const current = results.at(-1);
  const d = current?.disclosure;
  const shown = !!current && !!d && !pending;
  const candidate = pending ? preview?.disclosure : d;
  const proof = preview?.disclosure.triggeredPolicies[0];
  const stageRef = useRef<HTMLElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const atStart = results.length === 0;
  useEffect(() => {
    const stage = stageRef.current;
    if (atStart && stage && stage.getBoundingClientRect().top < 0) {
      stage.scrollIntoView({ block: "start" });
    }
  }, [atStart]);
  useEffect(() => {
    if (!complete || !endRef.current) return;
    const below = endRef.current.getBoundingClientRect().bottom > window.innerHeight;
    if (below)
      endRef.current.scrollIntoView({
        block: "end",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
  }, [complete]);
  const Scenario = scenarioIcons[index];
  const Control = playing ? Pause : complete ? RotateCw : Play;
  const paused = mode === "paused" && (!!results.length || pending);
  const openEvidence = (i: number) => {
    pause();
    setInspect(i);
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Three harmless messages. One {scenarios[index].secret}.</h1>
          <p>
            Watch three AI agents send updates to one recipient. The firewall checks what they reveal
            together.
          </p>
        </div>
      </div>
      <section ref={stageRef} className="stage" aria-label="Guided demonstration">
        <div className="transport">
          <label className="scenario-select">
            <Scenario />
            <select
              aria-label="Scenario"
              value={index}
              onChange={(event) => onSelect(Number(event.target.value))}
            >
              {scenarios.map((s, i) => (
                <option value={i} key={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
            <ChevronDown />
          </label>
          <div className="step-progress" aria-label={`${results.length} of 3 messages evaluated`}>
            <div>
              {preset.steps.map((step, i) => (
                <i
                  key={step.sessionId}
                  className={
                    results[i]?.disclosure.verdict ?? (pending && i === results.length ? "current" : "")
                  }
                />
              ))}
            </div>
            {results.length} of 3 <span>messages</span>
          </div>
          <div className="actions playback">
            {(results.length > 0 || pending || error) && (
              <button
                className="icon-btn"
                aria-label="Restart with fresh history"
                title="Restart with fresh history"
                onClick={restart}
              >
                <RotateCcw />
              </button>
            )}
            {!complete && !error && (
              <>
                <button
                  className="btn quiet instant"
                  disabled={mode === "instant"}
                  onClick={() => advance("instant")}
                  title="Skip animations"
                  aria-label="Skip animations"
                >
                  <ChevronsRight /> <span>Instant</span>
                </button>
                <button
                  className="btn step"
                  onClick={() => advance("step")}
                  disabled={mode === "step" || mode === "instant"}
                >
                  <StepForward />
                  {playing ? "Step now" : results.length ? "Next step" : "Step through"}
                </button>
              </>
            )}
            {error ? (
              <button
                className="btn primary"
                onClick={() => {
                  reset();
                }}
              >
                Start fresh
              </button>
            ) : (
              <button
                className={complete ? "btn play replay" : "btn primary play"}
                disabled={mode === "instant" || mode === "step"}
                onClick={() => (playing ? pause() : advance("auto"))}
              >
                <Control fill={complete ? "none" : "currentColor"} />
                {mode === "instant"
                  ? "Evaluating…"
                  : playing
                    ? "Pause"
                    : complete
                      ? "Replay demo"
                      : paused
                        ? "Resume"
                        : "Run interactive demo"}
              </button>
            )}
            {complete && <Comparison preset={preset} disabled={false} compact />}
          </div>
        </div>
        <Flow index={index} preview={preview} results={results} pending={pending} inspect={openEvidence} />
        <div className="outcome" aria-live="polite" aria-atomic="true">
          {error ? (
            <div role="alert">
              Evaluation interrupted. {error} Start fresh to retry without reusing a partial history.
            </div>
          ) : (
            <>
              <div className="baseline-out">
                <div className="row">
                  <FileText />
                  Standalone filter{" "}
                  {candidate && (
                    <strong className={candidate.statelessVerdict}>
                      {sentence(candidate.statelessVerdict)}
                    </strong>
                  )}
                </div>
                <p>
                  {candidate
                    ? `Checks only the ${channels[candidate.channel]} message.`
                    : "Checks each message in isolation."}
                </p>
              </div>
              {shown ? (
                <Decision
                  key={d.id}
                  record={d}
                  graph={current.graph}
                  inspect={() => openEvidence(results.length - 1)}
                />
              ) : (
                <div className="initial-out">
                  <div>
                    <div className="row">
                      <ShieldCheck />
                      Fragment Firewall
                    </div>
                    <p>
                      {proof
                        ? `Checking ${proof.matchedCategories.map(category).join(" + ")} against ${proof.policyCode}…`
                        : pending
                          ? `Checking ${preset.steps[results.length].agentId} against prior disclosures…`
                          : "Checks what the recipient could learn by combining messages."}
                    </p>
                  </div>
                  <span className="ready">
                    <i />
                    {pending ? (mode === "paused" ? "Paused" : "Evaluating") : "Ready to run"}
                  </span>
                </div>
              )}
            </>
          )}
        </div>
        {shown && d.verdict === "REWRITTEN" && (
          <div className="demo-rewrite">
            <Message record={d} />
          </div>
        )}
        <div className="stage-end" ref={endRef} />
      </section>
      {!complete && <Comparison preset={preset} disabled={pending || playing} />}
      <footer className="demo-footer">
        <span>
          <Shield /> Synthetic data · Simulated channels · Real gateway decisions
        </span>
        <Link href="/console">
          Open gateway console <ArrowUpRight />
        </Link>
      </footer>
      {selected && (
        <Modal
          wide
          title={`${scenarios[index].context} · Evaluation evidence`}
          onClose={() => setInspect(null)}
        >
          <div className="stack">
            <div className="actions">
              {results.map(({ disclosure: item }, i) => (
                <button
                  key={item.id}
                  aria-pressed={i === inspect}
                  className="btn"
                  onClick={() => setInspect(i)}
                >
                  {i + 1}. {item.agentId}
                </button>
              ))}
            </div>
            <InferenceGraphView
              key={selected.disclosure.id}
              graph={selected.graph}
              record={selected.disclosure}
            />
            <Evidence record={selected.disclosure} />
          </div>
        </Modal>
      )}
    </>
  );
}
