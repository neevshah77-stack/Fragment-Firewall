import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listPolicies, togglePolicyEnabled, upsertPolicy } from "@/lib/firewall/repository";

import { PolicySchema } from "@/lib/policySchema";

const ToggleSchema = z.object({
  id: z.string().min(1),
  enabled: z.boolean(),
});

export async function GET() {
  try {
    const policies = await listPolicies();
    return NextResponse.json({ policies });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load policies" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = PolicySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid policy payload",
          issues: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const policy = await upsertPolicy(parsed.data).catch((err) => {
      if (err?.code === "23505") return null;
      throw err;
    });
    if (!policy) return NextResponse.json({ error: "This policy code is already in use." }, { status: 409 });
    return NextResponse.json({ policy });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save policy" },
      { status: 500 },
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ToggleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid toggle payload" }, { status: 400 });
    }

    const policy = await togglePolicyEnabled(parsed.data.id, parsed.data.enabled);
    if (!policy) {
      return NextResponse.json({ error: "Policy not found" }, { status: 404 });
    }
    return NextResponse.json({ policy });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to toggle policy" },
      { status: 500 },
    );
  }
}
