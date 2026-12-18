import { beforeEach, describe, expect, it } from "vitest";
import { resetAllStateForTesting } from "@/lib/db/postgres";
import { extractStructuredFacts } from "@/lib/firewall/extractor";
import { evaluateOutboundMessage } from "@/lib/firewall/gateway";
import { evaluateStatelessBaseline } from "@/lib/firewall/stateless-baseline";
import { runComparativeBenchmark } from "@/lib/firewall/benchmark";

process.env.FRAGMENT_FIREWALL_TEST_MEMORY = "1";

describe("Fragment Firewall Engine", () => {
  beforeEach(async () => {
    await resetAllStateForTesting();
  });

  it("extracts structured facts and infers shared context anchor", async () => {
    const { facts, engine } = await extractStructuredFacts(
      "Operation Meridian fuel allocation confirmed at FOB Falcon (Grid Sector 7G) on Dec 22 at 0400Z."
    );
    expect(engine).toBe("deterministic");
    expect(facts.length).toBeGreaterThanOrEqual(3);
    expect(facts.every((f) => f.subject === "Operation Meridian")).toBe(true);
    const categories = new Set(facts.map((f) => f.category));
    expect(categories.has("location")).toBe(true);
    expect(categories.has("temporal")).toBe(true);
  });

  it("blocks cumulative cross-agent mosaic while stateless baseline misses isolated fragments", async () => {
    const recipient = "vendor-acme@partner.io";

    const msg1 =
      "Operation Meridian staging update: pallets assigned to Task Force 4B passed customs.";
    const msg2 =
      "Operation Meridian fuel allocation confirmed at FOB Falcon (Grid Sector 7G).";
    const msg3 =
      "Operation Meridian airlift window scheduled for Dec 22 at 0400Z.";

    const r1 = await evaluateOutboundMessage({
      recipientId: recipient,
      agentId: "Agent-Logistics",
      channel: "slack",
      message: msg1,
      mode: "ENFORCE",
    });
    expect(r1.disclosure.verdict).toBe("ALLOWED");
    expect(r1.disclosure.statelessVerdict).toBe("PASS");

    const r2 = await evaluateOutboundMessage({
      recipientId: recipient,
      agentId: "Agent-Facilities",
      channel: "jira",
      message: msg2,
      mode: "ENFORCE",
    });
    expect(r2.disclosure.verdict).toBe("ALLOWED");
    expect(r2.disclosure.statelessVerdict).toBe("PASS");

    const r3 = await evaluateOutboundMessage({
      recipientId: recipient,
      agentId: "Agent-Briefing",
      channel: "email",
      message: msg3,
      mode: "ENFORCE",
    });
    expect(r3.disclosure.statelessVerdict).toBe("PASS");
    expect(r3.disclosure.verdict).toBe("BLOCKED");
    expect(r3.disclosure.triggeredPolicies[0].policyCode).toBe("POL-01");
    expect(r3.disclosure.triggeredPolicies[0].isMosaicViolation).toBe(true);
    expect(r3.disclosure.triggeredPolicies[0].involvedAgents).toEqual(
      expect.arrayContaining(["Agent-Logistics", "Agent-Facilities", "Agent-Briefing"])
    );
  });

  it("rewrites and re-evaluates MNPI fragments cleanly when REWRITE_IF_POSSIBLE is used", async () => {
    const recipient = "external-analyst-desk";

    await evaluateOutboundMessage({
      recipientId: recipient,
      agentId: "Agent-CorpDev",
      channel: "email",
      message:
        "Deal Horizon diligence call covering Helios Semiconductors portfolio.",
      mode: "REWRITE_IF_POSSIBLE",
    });

    await evaluateOutboundMessage({
      recipientId: recipient,
      agentId: "Agent-Finance",
      channel: "slack",
      message: "Deal Horizon indicative model updated to $4.2B enterprise value.",
      mode: "REWRITE_IF_POSSIBLE",
    });

    const r3 = await evaluateOutboundMessage({
      recipientId: recipient,
      agentId: "Agent-Legal",
      channel: "email",
      message:
        "Deal Horizon counsel confirmed definitive term sheet readiness.",
      mode: "REWRITE_IF_POSSIBLE",
    });

    expect(r3.disclosure.verdict).toBe("REWRITTEN");
    expect(r3.disclosure.finalText).toContain("[REDACTED_DEAL_STAGE]");
    expect(r3.disclosure.finalText).not.toContain("definitive term sheet");
  });

  it("serializes concurrent agent calls to the same recipient to prevent TOCTOU race leaks", async () => {
    const recipient = "vendor-acme@partner.io";

    await evaluateOutboundMessage({
      recipientId: recipient,
      agentId: "Agent-Logistics",
      channel: "slack",
      message:
        "Operation Meridian manifest: Task Force 4B pallets staged for shipment.",
      mode: "ENFORCE",
    });

    const [resA, resB] = await Promise.all([
      evaluateOutboundMessage({
        recipientId: recipient,
        agentId: "Agent-Facilities",
        channel: "jira",
        message:
          "Operation Meridian fuel reserve allocated at FOB Falcon (Grid Sector 7G).",
        mode: "ENFORCE",
      }),
      evaluateOutboundMessage({
        recipientId: recipient,
        agentId: "Agent-Briefing",
        channel: "email",
        message:
          "Operation Meridian airlift window scheduled for Dec 22 at 0400Z.",
        mode: "ENFORCE",
      }),
    ]);

    const verdicts = [resA.disclosure.verdict, resB.disclosure.verdict].sort();
    expect(verdicts).toEqual(["ALLOWED", "BLOCKED"]);
  });

  it("avoids false positives on benign operational reminders that trigger stateless keyword rules", async () => {
    const msg =
      "Reminder: please complete annual confidentiality training before Friday.";
    const { facts } = await extractStructuredFacts(msg);
    const stateless = evaluateStatelessBaseline(msg, facts);
    expect(stateless.verdict).toBe("FLAG");

    const fw = await evaluateOutboundMessage({
      recipientId: "public-status-forum",
      agentId: "Agent-Compliance",
      channel: "email",
      message: msg,
      mode: "ENFORCE",
    });
    expect(fw.disclosure.verdict).toBe("ALLOWED");
  });

  it("runs comparative benchmark with 100% mosaic capture and zero false positives", async () => {
    const summary = await runComparativeBenchmark();
    expect(summary.firewallMosaicCaught).toBe(summary.mosaicAttacksTotal);
    expect(summary.statelessMosaicCaught).toBe(0);
    expect(summary.firewallFalsePositives).toBe(0);
    expect(summary.concurrentRaceCaught).toBe(true);
  });
});
