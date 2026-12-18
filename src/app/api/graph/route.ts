import { NextRequest, NextResponse } from "next/server";
import { buildInferenceGraph } from "@/lib/firewall/graph-engine";
import { getCommittedFactsForRecipient, listDisclosures } from "@/lib/firewall/repository";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const recipientId = searchParams.get("recipientId") || "vendor-acme@partner.io";

    const priorFacts = await getCommittedFactsForRecipient(recipientId);
    const recent = await listDisclosures({ recipientId, limit: 5 });
    if (searchParams.get("view") === "latest") {
      const latest = recent[0];
      const graph = buildInferenceGraph({
        recipientId,
        priorFacts: priorFacts.filter((f) => f.disclosureId !== latest?.id),
        candidateFacts: latest?.extractedFacts,
        candidateAgentId: latest?.agentId,
        candidateChannel: latest?.channel,
        candidateDisclosureId: latest?.id,
        triggeredPolicies: latest?.triggeredPolicies,
      });
      return NextResponse.json({ graph, latest, factCount: priorFacts.length, committedFacts: priorFacts });
    }
    const latestBlocked = recent.find((d) => d.triggeredPolicies.length > 0);

    const graph = buildInferenceGraph({
      recipientId,
      priorFacts,
      candidateFacts:
        latestBlocked && latestBlocked.verdict === "BLOCKED" ? latestBlocked.extractedFacts : [],
      candidateAgentId: latestBlocked?.agentId,
      candidateChannel: latestBlocked?.channel,
      candidateDisclosureId: latestBlocked?.id,
      triggeredPolicies: latestBlocked?.triggeredPolicies ?? [],
    });

    return NextResponse.json({ graph, factCount: priorFacts.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to build graph" },
      { status: 500 },
    );
  }
}
