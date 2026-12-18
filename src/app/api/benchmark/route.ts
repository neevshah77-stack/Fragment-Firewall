import { NextResponse } from "next/server";
import { runComparativeBenchmark } from "@/lib/firewall/benchmark";

export async function POST() {
  try {
    const summary = await runComparativeBenchmark();
    return NextResponse.json({ summary });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Benchmark execution failed" },
      { status: 500 }
    );
  }
}
