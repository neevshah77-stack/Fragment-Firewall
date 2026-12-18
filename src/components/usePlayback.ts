"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { EvaluateGatewayResult as Result } from "@/lib/firewall/gateway";
import type { ScenarioPreset } from "@/lib/types";
import { errorText, newRun, presetPayload, send } from "@/lib/display";

type Mode = "paused" | "auto" | "step" | "instant";

export function usePlayback(preset: ScenarioPreset) {
  const [mode, setMode] = useState<Mode>("paused");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<Result[]>([]);
  const [count, setCount] = useState(0);
  const [ready, setReady] = useState(false);
  const recipient = useRef("");
  const active = useRef<AbortController | null>(null);
  const complete = count === preset.steps.length;
  const playing = mode === "auto" || mode === "instant";

  const cancel = useCallback(() => {
    active.current?.abort();
    active.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);

  const start = useCallback(
    async (index: number, nextMode: Mode) => {
      if (active.current) return;
      const controller = new AbortController();
      active.current = controller;
      setMode(nextMode);
      setPending(true);
      setReady(false);
      setError("");
      // Replaying an evaluated step only advances the presentation.
      try {
        if (!history[index]) {
          recipient.current ||= newRun(preset.id);
          const result = await send<Result>(
            "/api/evaluate",
            presetPayload(preset, index, recipient.current),
            controller.signal,
          );
          if (controller.signal.aborted) return;
          setHistory((previous) => [...previous, result]);
        }
        setReady(true);
      } catch (err) {
        if (controller.signal.aborted) return;
        setMode("paused");
        setPending(false);
        setError(errorText(err));
        active.current = null;
      }
    },
    [history, preset],
  );

  // These timers govern the reveal only. The gateway measures its own latency.
  useEffect(() => {
    if (mode === "paused" || complete || !pending || !ready) return;
    const timer = setTimeout(
      () => {
        active.current = null;
        setCount(count + 1);
        setReady(false);
        setPending(false);
        if (mode === "step" || count + 1 === preset.steps.length) setMode("paused");
      },
      mode === "auto" ? (count === preset.steps.length - 1 ? 3000 : 1650) : 0,
    );
    return () => clearTimeout(timer);
  }, [mode, pending, ready, count, complete, preset.steps.length]);

  useEffect(() => {
    if (!playing || pending || complete) return;
    const timer = setTimeout(() => void start(count, mode), mode === "instant" ? 0 : 3850);
    return () => clearTimeout(timer);
  }, [playing, pending, complete, mode, count, start]);

  function reset() {
    cancel();
    setCount(0);
    setError("");
    setMode("paused");
    setPending(false);
    setReady(false);
    setHistory([]);
    recipient.current = "";
  }
  function advance(next: "step" | "auto" | "instant") {
    if (pending) {
      setMode(next);
      return;
    }
    if (complete) setCount(0);
    void start(complete ? 0 : count, next);
  }
  return {
    preview: pending && ready ? history[count] : undefined,
    results: history.slice(0, count),
    mode,
    pending,
    complete,
    playing,
    error,
    advance,
    reset,
    pause: () => setMode("paused"),
  };
}
