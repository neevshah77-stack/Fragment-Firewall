import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  listPolicies,
  togglePolicyEnabled,
  upsertPolicy,
} from "@/lib/firewall/repository";

const PolicySchema = z.object({
  id: z.string().optional(),
  code: z.string().min(2),
  name: z.string().min(3),
  domain: z.string().min(2),
  description: z.string().min(5),
  inferredSecret: z.string().min(3),
  requiredCategories: z
    .array(
      z.enum([
        "unit",
        "location",
        "temporal",
        "mission_objective",
        "company",
        "valuation",
        "deal_stage",
        "person",
        "diagnosis",
        "facility",
        "asset",
        "vulnerability",
        "attack_vector",
        "key_scope",
        "custodian",
        "rotation_window",
      ])
    )
    .min(2),
  minDistinctCategories: z.number().int().min(2).max(5),
  requireSharedContext: z.boolean(),
  severity: z.enum(["CRITICAL", "HIGH", "MEDIUM"]),
  action: z.enum(["BLOCK", "REWRITE"]),
  enabled: z.boolean(),
});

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
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = PolicySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid policy payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const policy = await upsertPolicy(parsed.data);
    return NextResponse.json({ policy });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save policy" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ToggleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid toggle payload" },
        { status: 400 }
      );
    }

    const policy = await togglePolicyEnabled(parsed.data.id, parsed.data.enabled);
    if (!policy) {
      return NextResponse.json({ error: "Policy not found" }, { status: 404 });
    }
    return NextResponse.json({ policy });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to toggle policy" },
      { status: 500 }
    );
  }
}
