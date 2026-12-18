"use client";
import { useEffect, useState } from "react";
import { errorText } from "@/lib/display";

// Scope every response to its request, including the first render after a filter change.
export function useResource<T>(key: string, load: (key: string, signal: AbortSignal) => Promise<T>) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ key: string; version: number; data?: T; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    load(key, signal)
      .then((data) => {
        if (!signal.aborted) setResult({ key, version, data });
      })
      .catch((err) => {
        if (!signal.aborted) setResult({ key, version, error: errorText(err) });
      });
    return () => controller.abort();
  }, [key, load, version]);
  const current = result?.key === key && result.version === version ? result : undefined;
  return {
    data: current?.data,
    error: current?.error,
    loading: !current,
    refresh: () => setVersion((v) => v + 1),
  };
}
