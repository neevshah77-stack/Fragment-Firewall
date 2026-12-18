"use client";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Database, Expand, Focus, GitFork, Maximize2, Minus, Plus, RotateCcw, X } from "lucide-react";
import { category, channels, recipientName, secretName, sentence } from "@/lib/display";
import type { DisclosureRecord, InferenceGraphData, InferenceGraphNode as Node } from "@/lib/types";
import { Modal } from "./Modal";

type Props = { graph: InferenceGraphData; record?: DisclosureRecord };
type Point = { x: number; y: number; w: number; h: number };
const kinds = ["recipient", "subject", "fact", "inferred_secret"] as const;
function name(node: Node) {
  switch (node.kind) {
    case "fact":
      return node.spanText ?? node.label;
    case "inferred_secret":
      return secretName(node.label.split(": ").slice(1).join(": "));
    case "recipient":
      return recipientName(node.label);
    default:
      return node.label;
  }
}
function status(n: Node, d?: DisclosureRecord) {
  if (n.kind === "recipient") return "Recipient";
  if (n.kind === "subject") return "Context";
  if (n.kind === "inferred_secret") return `Inferred · ${n.label.split(":")[0]}`;
  if (!d || d.id !== n.disclosureId) return "Prior";
  return d.verdict === "BLOCKED"
    ? "Withheld"
    : d.verdict === "REWRITTEN"
      ? d.triggeredPolicies.some((p) => p.newFactIds.includes(n.id.slice(5)))
        ? "Redacted"
        : "Proposed"
      : "Released";
}
function Edge({
  a,
  b,
  narrow,
  kind,
  label,
}: {
  a: Point;
  b: Point;
  narrow: boolean;
  kind: string;
  label: string;
}) {
  const y = a.y + a.h / 2,
    v = b.y + b.h / 2;
  const right = kind === "inference_trigger";
  const x = narrow && !right ? a.x : a.x + a.w,
    u = narrow && right ? b.x + b.w : b.x;
  const mid = narrow ? x + (right ? 31 : -31) : (x + u) / 2;
  return (
    <g className={kind}>
      <title>{sentence(label)}</title>
      <path d={`M${x},${y} C${mid},${y} ${mid},${v} ${u},${v}`} pathLength={1} />
      <circle cx={u} cy={v} r={3} />
    </g>
  );
}
function Canvas({
  graph,
  record,
  expand,
  expanded = false,
}: { expand?: () => void; expanded?: boolean } & Props) {
  const [filter, setFilter] = useState(false);
  const [selection, setSelection] = useState("");
  const [zoom, setZoom] = useState<number | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({ boxes: new Map<string, Point>(), fit: 1, narrow: false });
  const nodes = useMemo(() => {
    if (!filter) return graph.nodes;
    const ids = new Set(graph.nodes.filter((n) => n.origin === "violated").map((n) => n.id));
    for (const edge of graph.edges) if (ids.has(edge.target)) ids.add(edge.source);
    return graph.nodes.filter((n) => ids.has(n.id) || n.kind === "recipient");
  }, [graph, filter]);

  // Use rendered dimensions instead of estimating the width of variable-length labels.
  useLayoutEffect(() => {
    const frame = viewport.current!,
      layer = content.current!;
    const items = layer.querySelectorAll<HTMLButtonElement>("[data-node]");
    const measure = () => {
      const boxes = new Map<string, Point>();
      items.forEach((item) =>
        boxes.set(item.dataset.node!, {
          x: item.offsetLeft,
          y: item.offsetTop,
          w: item.offsetWidth,
          h: item.offsetHeight,
        }),
      );
      setLayout({
        boxes,
        fit: Math.min(1, frame.clientWidth / layer.offsetWidth, frame.clientHeight / layer.offsetHeight),
        narrow: frame.clientWidth < 701,
      });
    };
    const obs = new ResizeObserver(measure);
    [frame, layer, ...items].forEach((el) => obs.observe(el));
    measure();
    return () => obs.disconnect();
  }, [nodes]);
  const scale = zoom ?? Math.max(layout.fit, 0.86);
  const selected = nodes.find((n) => n.id === selection);
  const hasProof = nodes.some((n) => n.kind === "inferred_secret");
  function reset(fit = false) {
    setZoom(fit ? layout.fit : null);
    setPan({ x: 0, y: 0 });
  }
  function changeZoom(delta: number) {
    setZoom(Math.max(0.1, Math.min(2.5, scale + delta)));
  }
  return (
    <div className={`graph ${expanded ? "full" : ""}`}>
      <div className="graph-tools between">
        <h3 className="row">
          <GitFork />
          Inference graph
        </h3>
        <div className="actions">
          {hasProof && (
            <button
              className="btn"
              aria-pressed={filter}
              onClick={() => {
                setFilter(!filter);
                setSelection("");
                reset();
              }}
            >
              <Focus />
              {filter ? "All nodes" : "Policy path"}
            </button>
          )}
          <button
            title="Zoom out"
            className="icon-btn"
            aria-label="Zoom out graph"
            onClick={() => changeZoom(-0.15)}
          >
            <Minus />
          </button>
          <span className="zoom">{Math.round(scale * 100)}%</span>
          <button
            title="Zoom in"
            className="icon-btn"
            aria-label="Zoom in graph"
            onClick={() => changeZoom(0.15)}
          >
            <Plus />
          </button>
          <button
            title="Fit to view"
            className="icon-btn"
            aria-label="Fit to view"
            onClick={() => reset(true)}
          >
            <Expand />
          </button>
          <button
            title="Reset graph view"
            className="icon-btn"
            aria-label="Reset graph view"
            onClick={() => reset()}
          >
            <RotateCcw />
          </button>
          {expand && (
            <button title="Expand graph" className="icon-btn" aria-label="Expand graph" onClick={expand}>
              <Maximize2 />
            </button>
          )}
        </div>
      </div>
      <div
        className="graph-frame"
        ref={viewport}
        tabIndex={0}
        role="region"
        aria-label="Knowledge graph. Drag or use arrow keys to pan. Tab to inspect nodes."
        onPointerDown={(e) => {
          if (e.button !== 0 || (e.target as Element).closest("button")) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
        }}
        onPointerMove={(e) => {
          if (drag.current) setPan({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y });
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onKeyDown={(e) => {
          const movement: Record<string, number[]> = {
            ArrowUp: [0, 36],
            ArrowDown: [0, -36],
            ArrowLeft: [36, 0],
            ArrowRight: [-36, 0],
          };
          const step = movement[e.key];
          if (step) {
            e.preventDefault();
            setPan({ x: pan.x + step[0], y: pan.y + step[1] });
          }
        }}
      >
        <div
          ref={content}
          data-testid="graph-content"
          className="graph-content"
          style={{ transform: `translate(-50%,-50%) translate(${pan.x}px,${pan.y}px) scale(${scale})` }}
        >
          <svg data-testid="inference-graph-svg" aria-hidden="true" width="100%" height="100%" fill="none">
            {graph.edges.map((edge) => {
              const a = layout.boxes.get(edge.source),
                b = layout.boxes.get(edge.target);
              return a && b ? (
                <Edge key={edge.id} a={a} b={b} narrow={layout.narrow} kind={edge.kind} label={edge.label} />
              ) : null;
            })}
          </svg>
          {kinds.map((kind) => {
            const group = nodes.filter((n) => n.kind === kind);
            if (!group.length) return null;
            return (
              <div className={`graph-column ${kind === "recipient" ? "receiver" : kind}`} key={kind}>
                {group.map((n) => {
                  const candidate = n.kind === "fact" && !!record && n.disclosureId === record.id;
                  const tone =
                    n.kind === "inferred_secret"
                      ? "inferred"
                      : candidate
                        ? `candidate ${record?.verdict}`
                        : n.kind === "fact"
                          ? "prior"
                          : n.kind === "recipient"
                            ? "receiver"
                            : n.kind;
                  const detail = status(n, record);
                  return (
                    <button
                      key={n.id}
                      data-node={n.id}
                      className={`node ${tone}`}
                      title={`${n.label} · ${n.agentId || detail}`}
                      aria-pressed={n.id === selection}
                      onFocus={(event) => {
                        if (!event.currentTarget.matches(":focus-visible")) return;
                        const box = layout.boxes.get(n.id),
                          layer = content.current!;
                        if (box)
                          setPan({
                            x: (layer.offsetWidth / 2 - box.x - box.w / 2) * scale,
                            y: (layer.offsetHeight / 2 - box.y - box.h / 2) * scale,
                          });
                      }}
                      onClick={() => setSelection(n.id === selection ? "" : n.id)}
                    >
                      <span>
                        {n.category ? `${category(n.category)} · ` : ""}
                        {detail}
                      </span>
                      <strong>{name(n)}</strong>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <div className="legend">
        <span>Prior facts</span>
        <span>New message</span>
        <span>Policy evidence</span>
        <span>Drag to pan · Select a node</span>
      </div>
      {selected && (
        <NodeDetails
          key={selected.id}
          node={selected}
          graph={graph}
          record={record}
          close={() => setSelection("")}
        />
      )}
    </div>
  );
}
function NodeDetails({ node: n, graph, record: d, close }: Props & { node: Node; close: () => void }) {
  const candidate = d && n.disclosureId === d.id ? d : undefined;
  const text = n.originalText ?? candidate?.originalText;
  const relationships = graph.edges.filter((e) => e.source === n.id || e.target === n.id);
  return (
    <div className="node-details" data-testid="node-details">
      <div className="between">
        <h3>
          {n.category ? category(n.category) + " · " : ""}
          {name(n)}
        </h3>
        <button className="icon-btn" aria-label="Dismiss node" onClick={close}>
          <X />
        </button>
      </div>
      <p>
        {status(n, d)}
        {n.agentId && ` · ${n.agentId}`}
        {n.channel && ` · ${channels[n.channel]}`}{" "}
        {(n.sessionId ?? candidate?.sessionId) && ` · ${n.sessionId ?? candidate?.sessionId}`}{" "}
        {n.disclosureId}
      </p>
      {text && <p>{text}</p>}
      {relationships.map((edge) => (
        <div key={edge.id} className="small muted">
          {sentence(edge.label)} ·{" "}
          {
            graph.nodes.find((other) => other.id === (edge.source === n.id ? edge.target : edge.source))
              ?.label
          }
        </div>
      ))}
    </div>
  );
}
export function InferenceGraphView({
  graph,
  record,
}: {
  graph: InferenceGraphData | null;
  record?: DisclosureRecord;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!graph || graph.nodes.length <= 1)
    return (
      <div className="empty graph-placeholder">
        <Database />
        <h3>No recognized facts yet</h3>
        <p>Evaluate a message to trace the recipient’s knowledge.</p>
      </div>
    );
  return (
    <>
      <Canvas graph={graph} record={record} expand={() => setExpanded(true)} />
      {expanded && (
        <Modal wide title="Recipient knowledge" onClose={() => setExpanded(false)}>
          <Canvas graph={graph} record={record} expanded />
        </Modal>
      )}
    </>
  );
}
