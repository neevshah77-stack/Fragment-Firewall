import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { evaluateOutboundMessage } from "@/lib/firewall/gateway";

const SingleRequestSchema = z.object({
  recipientId: z.string().min(1),
  agentId: z.string().min(1),
  channel: z.enum(["email", "slack", "jira", "webhook"]),
  sessionId: z.string().optional(),
  message: z.string().min(1),
  mode: z
    .enum(["ENFORCE", "REWRITE_IF_POSSIBLE", "AUDIT_ONLY"])
    .optional(),
  useLlm: z.boolean().optional(),
});

const ConcurrentRequestSchema = z.object({
  concurrent: z.array(SingleRequestSchema).min(2).max(4),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (body && Array.isArray(body.concurrent)) {
      const parsed = ConcurrentRequestSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid concurrent payload", issues: parsed.error.flatten() },
          { status: 400 }
        );
      }

      const results = await Promise.all(
        parsed.data.concurrent.map((item) => evaluateOutboundMessage(item))
      );
      return NextResponse.json({
        mode: "concurrent",
        results,
      });
    }

    const parsed = SingleRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await evaluateOutboundMessage(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/evaluate error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gateway evaluation failed" },
      { status: 500 }
    );
  }
}
