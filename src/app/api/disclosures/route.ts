import { NextRequest, NextResponse } from "next/server";
import { clearRecipientState, listDisclosures } from "@/lib/firewall/repository";
import { resetAllStateForTesting, storageMode } from "@/lib/db/postgres";
import type { Verdict } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const recipientId = searchParams.get("recipientId") || undefined;
    const agentId = searchParams.get("agentId") || undefined;
    const verdict = (searchParams.get("verdict") as Verdict | null) || undefined;
    const scope = searchParams.get("scope");

    const disclosures = await listDisclosures({
      recipientId,
      agentId,
      verdict,
      scope: scope === "gateway" || scope === "benchmark" || scope === "demo" ? scope : undefined,
      limit: 120,
    });

    return NextResponse.json({ disclosures });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load disclosures" },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const recipientId = searchParams.get("recipientId");

    if (recipientId) {
      await clearRecipientState(recipientId);
      return NextResponse.json({ cleared: recipientId });
    }

    if (storageMode() !== "memory") {
      return NextResponse.json(
        { error: "A recipient ID is required outside a disposable test database." },
        { status: 400 },
      );
    }
    await resetAllStateForTesting();
    return NextResponse.json({ cleared: "all" });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to clear state" },
      { status: 500 },
    );
  }
}
