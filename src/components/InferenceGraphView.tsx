"use client";

import React, { useMemo, useState } from "react";
import { Maximize2, Minus, Plus, RotateCcw } from "lucide-react";
import type { InferenceGraphData, InferenceGraphNode } from "@/lib/types";

interface PositionedNode extends InferenceGraphNode {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function InferenceGraphView({
  graph,
}: {
  graph: InferenceGraphData | null;
}) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<{ x: number; y: number } | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [violationsOnly, setViolationsOnly] = useState(false);

  const layout = useMemo(() => {
    if (!graph || graph.nodes.length === 0) {
      return {
        nodes: [] as PositionedNode[],
        edges: [],
        width: 880,
        height: 360,
      };
    }

    const filteredNodes = violationsOnly
      ? graph.nodes.filter(
          (n) =>
            n.kind === "recipient" ||
            n.kind === "subject" ||
            n.origin === "violated" ||
            n.kind === "inferred_secret"
        )
      : graph.nodes;

    const visibleIds = new Set(filteredNodes.map((n) => n.id));
    const filteredEdges = graph.edges.filter(
      (e) => visibleIds.has(e.source) && visibleIds.has(e.target)
    );

    const recipients = filteredNodes.filter((n) => n.kind === "recipient");
    const subjects = filteredNodes.filter((n) => n.kind === "subject");
    const facts = filteredNodes.filter((n) => n.kind === "fact");
    const secrets = filteredNodes.filter((n) => n.kind === "inferred_secret");

    const maxColCount = Math.max(
      recipients.length,
      subjects.length,
      facts.length,
      secrets.length,
      1
    );
    const canvasHeight = Math.max(360, maxColCount * 76 + 60);

    const placeColumn = (
      items: InferenceGraphNode[],
      x: number,
      width: number,
      height: number
    ): PositionedNode[] => {
      const totalH = items.length * (height + 18);
      const startY = Math.max(30, (canvasHeight - totalH) / 2);
      return items.map((item, idx) => ({
        ...item,
        x,
        y: startY + idx * (height + 18),
        width,
        height,
      }));
    };

    const positioned: PositionedNode[] = [
      ...placeColumn(recipients, 24, 155, 48),
      ...placeColumn(subjects, 225, 165, 46),
      ...placeColumn(facts, 440, 210, 56),
      ...placeColumn(secrets, 700, 195, 58),
    ];

    return {
      nodes: positioned,
      edges: filteredEdges,
      width: 920,
      height: canvasHeight,
    };
  }, [graph, violationsOnly]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, PositionedNode>();
    for (const n of layout.nodes) {
      map.set(n.id, n);
    }
    return map;
  }, [layout.nodes]);

  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;

  if (!graph || graph.nodes.length <= 1) {
    return (
      <div className="flex h-[360px] flex-col items-center justify-center rounded border border-dashed border-[#cdd0d5] bg-[#f8f9fb] p-6 text-center">
        <div className="font-mono text-[11px] uppercase tracking-wider text-[#7c828d]">
          Recipient Knowledge Graph Empty
        </div>
        <p className="mt-1.5 max-w-md text-[12px] text-[#525866]">
          Dispatch an outbound message or run a multi-agent scenario preset to
          inspect cumulative fact nodes, cross-agent provenance, and inference
          paths.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col rounded border border-[#e2e4e9] bg-white">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e4e9] bg-[#f8f9fb] px-3 py-2">
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#525866]">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-[#64748b] bg-[#f1f5f9]" />
            Prior Disclosed
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-[#1d4ed8] bg-[#eff6ff]" />
            New Candidate
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-[#b91c1c] bg-[#fef2f2]" />
            Violating Inference
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViolationsOnly((v) => !v)}
            className={`rounded border px-2 py-1 font-mono text-[10px] font-medium transition-colors ${
              violationsOnly
                ? "border-[#991b1b] bg-[#fef2f2] text-[#991b1b]"
                : "border-[#cdd0d5] bg-white text-[#383e4a] hover:bg-[#f4f5f7]"
            }`}
          >
            {violationsOnly ? "VIOLATING PATHS" : "ALL NODES"}
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
            className="rounded border border-[#cdd0d5] bg-white p-1 text-[#383e4a] hover:bg-[#f4f5f7]"
            aria-label="Zoom out graph"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-center font-mono text-[11px] tabular-nums text-[#525866]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}
            className="rounded border border-[#cdd0d5] bg-white p-1 text-[#383e4a] hover:bg-[#f4f5f7]"
            aria-label="Zoom in graph"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="rounded border border-[#cdd0d5] bg-white p-1 text-[#383e4a] hover:bg-[#f4f5f7]"
            aria-label="Reset graph view"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive SVG Canvas */}
      <div
        className="relative h-[360px] w-full cursor-grab overflow-hidden bg-[#fcfcfd] active:cursor-grabbing"
        onMouseDown={(e) => {
          setDragging({ x: e.clientX - pan.x, y: e.clientY - pan.y });
        }}
        onMouseMove={(e) => {
          if (!dragging) return;
          setPan({ x: e.clientX - dragging.x, y: e.clientY - dragging.y });
        }}
        onMouseUp={() => setDragging(null)}
        onMouseLeave={() => setDragging(null)}
      >
        <svg
          data-testid="inference-graph-svg"
          width="100%"
          height="100%"
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="select-none"
        >
          <defs>
            <pattern
              id="grid-dots"
              width="20"
              height="20"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="1" cy="1" r="0.8" fill="#dfe2e8" />
            </pattern>
            <marker
              id="arrow-muted"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8" />
            </marker>
            <marker
              id="arrow-blue"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563eb" />
            </marker>
            <marker
              id="arrow-red"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#b91c1c" />
            </marker>
          </defs>

          <rect width={layout.width} height={layout.height} fill="url(#grid-dots)" />

          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {/* Column Headers */}
            <text x="24" y="18" className="fill-[#7c828d] font-mono text-[10px]">
              1. RECIPIENT
            </text>
            <text x="225" y="18" className="fill-[#7c828d] font-mono text-[10px]">
              2. CONTEXT ANCHOR
            </text>
            <text x="440" y="18" className="fill-[#7c828d] font-mono text-[10px]">
              3. EXTRACTED FRAGMENTS
            </text>
            <text x="700" y="18" className="fill-[#7c828d] font-mono text-[10px]">
              4. INFERRED SECRET
            </text>

            {/* Edges */}
            {layout.edges.map((edge) => {
              const src = nodeMap.get(edge.source);
              const dst = nodeMap.get(edge.target);
              if (!src || !dst) return null;

              const x1 = src.x + src.width;
              const y1 = src.y + src.height / 2;
              const x2 = dst.x;
              const y2 = dst.y + dst.height / 2;
              const midX = (x1 + x2) / 2;

              const stroke =
                edge.kind === "inference_trigger"
                  ? "#b91c1c"
                  : edge.kind === "candidate"
                  ? "#2563eb"
                  : "#94a3b8";

              const marker =
                edge.kind === "inference_trigger"
                  ? "url(#arrow-red)"
                  : edge.kind === "candidate"
                  ? "url(#arrow-blue)"
                  : "url(#arrow-muted)";

              return (
                <g key={edge.id}>
                  <path
                    d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={edge.kind === "inference_trigger" ? 1.8 : 1.3}
                    strokeDasharray={edge.kind === "inference_trigger" ? "4 3" : undefined}
                    markerEnd={marker}
                  />
                  <text
                    x={midX}
                    y={(y1 + y2) / 2 - 4}
                    textAnchor="middle"
                    className="fill-[#64748b] font-mono text-[9px]"
                  >
                    {edge.label}
                  </text>
                </g>
              );
            })}

            {/* Nodes */}
            {layout.nodes.map((node) => {
              const isSelected = selectedNodeId === node.id;
              let fill = "#ffffff";
              let stroke = "#cbd5e1";
              let titleColor = "#111318";
              let metaText = node.kind.toUpperCase();

              if (node.kind === "recipient") {
                fill = "#111318";
                stroke = "#111318";
                titleColor = "#ffffff";
                metaText = "EXTERNAL RECIPIENT";
              } else if (node.kind === "inferred_secret") {
                fill = "#fef2f2";
                stroke = "#b91c1c";
                titleColor = "#991b1b";
                metaText = `VIOLATION • ${node.severity ?? "CRITICAL"}`;
              } else if (node.origin === "violated") {
                fill = "#fef2f2";
                stroke = "#b91c1c";
                titleColor = "#991b1b";
                metaText = `${node.agentId ?? "Agent"} • ${node.channel ?? ""}`;
              } else if (node.origin === "candidate") {
                fill = "#eff6ff";
                stroke = "#1d4ed8";
                titleColor = "#1e3a8a";
                metaText = `NEW • ${node.agentId ?? ""} (${node.channel ?? ""})`;
              } else if (node.origin === "prior") {
                fill = "#f8fafc";
                stroke = "#64748b";
                titleColor = "#1e293b";
                metaText =
                  node.kind === "fact"
                    ? `PRIOR • ${node.agentId ?? ""} (${node.channel ?? ""})`
                    : "SHARED CONTEXT";
              }

              const truncatedLabel =
                node.label.length > 26
                  ? `${node.label.slice(0, 24)}…`
                  : node.label;

              return (
                <g
                  key={node.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedNodeId(node.id);
                  }}
                  className="cursor-pointer"
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.width}
                    height={node.height}
                    rx={4}
                    fill={fill}
                    stroke={isSelected ? "#111318" : stroke}
                    strokeWidth={isSelected ? 2.2 : 1.3}
                  />
                  <text
                    x={node.x + 10}
                    y={node.y + 18}
                    fill={node.kind === "recipient" ? "#9ca3af" : "#64748b"}
                    className="font-mono text-[9px] uppercase"
                  >
                    {metaText.slice(0, 28)}
                  </text>
                  <text
                    x={node.x + 10}
                    y={node.y + 36}
                    fill={titleColor}
                    className="text-[11.5px] font-semibold"
                  >
                    {truncatedLabel}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Node Provenance Inspector */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e4e9] bg-[#f8f9fb] px-3 py-2 text-[11px]">
        {selectedNode ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[#383e4a]">
            <span>
              <strong className="text-[#111318]">NODE:</strong> {selectedNode.label}
            </span>
            {selectedNode.agentId && (
              <span>
                <strong className="text-[#111318]">AGENT:</strong>{" "}
                {selectedNode.agentId}
              </span>
            )}
            {selectedNode.channel && (
              <span>
                <strong className="text-[#111318]">CHANNEL:</strong>{" "}
                {selectedNode.channel}
              </span>
            )}
            {selectedNode.disclosureId && (
              <span>
                <strong className="text-[#111318]">DISCLOSURE:</strong>{" "}
                {selectedNode.disclosureId}
              </span>
            )}
          </div>
        ) : (
          <span className="flex items-center gap-1.5 text-[#7c828d]">
            <Maximize2 className="h-3 w-3" />
            Click any graph node to inspect agent, channel, and disclosure
            provenance. Drag canvas to pan.
          </span>
        )}
      </div>
    </div>
  );
}
