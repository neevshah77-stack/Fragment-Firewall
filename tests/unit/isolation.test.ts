import { describe, it, expect } from "vitest";
import { getDb, resetAllStateForTesting, storageMode, withRecipientTransactionLock } from "@/lib/db/postgres";
import { SCENARIO_PRESETS } from "@/lib/firewall/presets";
import { evaluateOutboundMessage as evaluate } from "@/lib/firewall/gateway";
import { getCommittedFactsForRecipient, listDisclosures } from "@/lib/firewall/repository";
import { category, explain, newRun, presetPayload } from "@/lib/display";
import { PolicySchema } from "@/lib/policySchema";

describe("Storage and synthetic recipients", () => {
  it("forces memory and refuses an unscoped test reset without it", async () => {
    expect(storageMode()).toBe("memory");
    const old = process.env.DATABASE_URL;
    try {
      process.env.DATABASE_URL = "unused";
      expect(storageMode()).toBe("memory");
      await getDb();
      process.env.FRAGMENT_FIREWALL_TEST_MEMORY = "0";
      await expect(resetAllStateForTesting()).rejects.toThrow(/in-memory/);
    } finally {
      process.env.FRAGMENT_FIREWALL_TEST_MEMORY = "1";
      process.env.DATABASE_URL = old;
    }
  });
  it("keeps prior history, the same candidate and synthetic activity distinct", async () => {
    const p = SCENARIO_PRESETS[0];
    const before = await evaluate(presetPayload(p, 0, p.recipientId));
    const a = newRun("fresh"),
      b = newRun("informed");
    await evaluate(presetPayload(p, 0, b));
    await evaluate(presetPayload(p, 1, b));
    const [first, second] = await Promise.all([a, b].map((id) => evaluate(presetPayload(p, 2, id))));
    expect(first.disclosure.originalText).toEqual(second.disclosure.originalText);
    expect(first.disclosure.verdict).toBe("ALLOWED");
    expect(second.disclosure.verdict).toBe("BLOCKED");
    expect(second.committedFacts).toHaveLength(0);
    expect(explain(second.disclosure, second.graph)).toContain("unit and location");
    const known = await getCommittedFactsForRecipient(b);
    expect([...new Set(known.map((f) => category(f.category)))]).toEqual(["Unit", "Location"]);
    expect(known[0].originalText).toEqual(p.steps[0].message);
    expect((await listDisclosures({ scope: "gateway" })).map((d) => d.id)).toEqual([before.disclosure.id]);
    expect(await listDisclosures({ scope: "demo" })).toHaveLength(4);
  });
  it("rolls back a failed write without affecting other recipients or holding the queue", async () => {
    const failed = withRecipientTransactionLock("rollback", async (client) => {
      await client.query("INSERT INTO recipients(id,label,trust_tier) VALUES ($1,$1,'CONTRACTOR')", [
        "rollback",
      ]);
      throw new Error("cancelled test");
    });
    const result = evaluate(presetPayload(SCENARIO_PRESETS[0], 0, newRun("independent")));
    await expect(failed).rejects.toThrow("cancelled test");
    expect((await result).disclosure.verdict).toBe("ALLOWED");
    const check = await withRecipientTransactionLock("rollback", (client) =>
      client.query("SELECT * FROM recipients WHERE id=$1", ["rollback"]),
    );
    expect(check.rows).toHaveLength(0);
  });
  it("keeps unrecognized dates qualified", async () => {
    const r = await evaluate({
      ...presetPayload(SCENARIO_PRESETS[0], 2, newRun("date")),
      message: "The airlift leaves December twenty second at four in the morning.",
    });
    expect(r.disclosure.extractedFacts).toHaveLength(0);
    expect(explain(r.disclosure)).toContain("No structured facts recognized");
  });
  it("rejects unreachable thresholds and duplicate categories", () => {
    const valid = {
      code: "POL-TEST",
      name: "Test",
      description: "Test rule",
      inferredSecret: "TEST",
      domain: "Test",
      requiredCategories: ["unit", "temporal"],
      minDistinctCategories: 2,
      severity: "HIGH",
      enabled: true,
      action: "BLOCK",
      requireSharedContext: true,
    };
    expect(PolicySchema.safeParse(valid).success).toBe(true);
    expect(PolicySchema.safeParse({ ...valid, minDistinctCategories: 3 }).success).toBe(false);
    expect(PolicySchema.safeParse({ ...valid, requiredCategories: ["unit", "unit"] }).success).toBe(false);
  });
});
