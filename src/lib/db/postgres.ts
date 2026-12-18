import path from "node:path";
import fs from "node:fs";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import { DEFAULT_POLICIES, DEFAULT_RECIPIENTS } from "@/lib/firewall/presets";

export interface SqlClient {
  query<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<{ rows: T[] }>;
}

interface GlobalDbState {
  initializedPromise?: Promise<void>;
  pglite?: PGlite;
  pgPool?: Pool;
  recipientLocks?: Map<string, Promise<void>>;
}

const globalForDb = globalThis as unknown as { __fragmentFirewallDb?: GlobalDbState };
if (!globalForDb.__fragmentFirewallDb) {
  globalForDb.__fragmentFirewallDb = {
    recipientLocks: new Map<string, Promise<void>>(),
  };
}
const dbState = globalForDb.__fragmentFirewallDb;

async function getRawClient(): Promise<SqlClient> {
  if (process.env.DATABASE_URL) {
    if (!dbState.pgPool) {
      dbState.pgPool = new Pool({
        connectionString: process.env.DATABASE_URL,
      });
    }
    return {
      async query<T = Record<string, unknown>>(sql: string, params?: unknown[]) {
        const res = await dbState.pgPool!.query(sql, params);
        return { rows: res.rows as T[] };
      },
    };
  }

  if (!dbState.pglite) {
    if (process.env.FRAGMENT_FIREWALL_TEST_MEMORY === "1") {
      dbState.pglite = new PGlite();
    } else {
      const dataDir = path.join(process.cwd(), ".data", "pglite");
      fs.mkdirSync(dataDir, { recursive: true });
      dbState.pglite = new PGlite(dataDir);
    }
  }

  return {
    async query<T = Record<string, unknown>>(sql: string, params?: unknown[]) {
      const res = await dbState.pglite!.query<T>(sql, params);
      return { rows: res.rows };
    },
  };
}

async function runSchemaAndSeed(): Promise<void> {
  const client = await getRawClient();

  await client.query(`
    CREATE TABLE IF NOT EXISTS recipients (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      trust_tier TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS policies (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      domain TEXT NOT NULL,
      description TEXT NOT NULL,
      inferred_secret TEXT NOT NULL,
      required_categories JSONB NOT NULL,
      min_distinct_categories INTEGER NOT NULL,
      require_shared_context BOOLEAN NOT NULL DEFAULT TRUE,
      severity TEXT NOT NULL,
      action TEXT NOT NULL,
      enabled BOOLEAN NOT NULL DEFAULT TRUE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS disclosures (
      id TEXT PRIMARY KEY,
      recipient_id TEXT NOT NULL REFERENCES recipients(id) ON DELETE CASCADE,
      agent_id TEXT NOT NULL,
      channel TEXT NOT NULL,
      session_id TEXT NOT NULL,
      original_text TEXT NOT NULL,
      final_text TEXT NOT NULL,
      verdict TEXT NOT NULL,
      stateless_verdict TEXT NOT NULL,
      stateless_reason TEXT NOT NULL,
      extracted_facts JSONB NOT NULL,
      triggered_policies JSONB NOT NULL,
      audit_trail JSONB NOT NULL,
      tx_lock_id TEXT NOT NULL,
      extraction_engine TEXT NOT NULL,
      latency_ms INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS knowledge_facts (
      id TEXT PRIMARY KEY,
      recipient_id TEXT NOT NULL REFERENCES recipients(id) ON DELETE CASCADE,
      disclosure_id TEXT NOT NULL REFERENCES disclosures(id) ON DELETE CASCADE,
      agent_id TEXT NOT NULL,
      channel TEXT NOT NULL,
      session_id TEXT NOT NULL,
      subject TEXT NOT NULL,
      predicate TEXT NOT NULL,
      object TEXT NOT NULL,
      category TEXT NOT NULL,
      span_text TEXT NOT NULL,
      confidence DOUBLE PRECISION NOT NULL,
      committed BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_facts_recipient_committed
    ON knowledge_facts (recipient_id, committed);
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_disclosures_recipient_created
    ON disclosures (recipient_id, created_at DESC);
  `);

  for (const r of DEFAULT_RECIPIENTS) {
    await client.query(
      `INSERT INTO recipients (id, label, trust_tier)
       VALUES ($1, $2, $3)
       ON CONFLICT (id) DO NOTHING`,
      [r.id, r.label, r.trustTier]
    );
  }

  for (const p of DEFAULT_POLICIES) {
    await client.query(
      `INSERT INTO policies (
         id, code, name, domain, description, inferred_secret,
         required_categories, min_distinct_categories, require_shared_context,
         severity, action, enabled
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12)
       ON CONFLICT (id) DO NOTHING`,
      [
        p.id,
        p.code,
        p.name,
        p.domain,
        p.description,
        p.inferredSecret,
        JSON.stringify(p.requiredCategories),
        p.minDistinctCategories,
        p.requireSharedContext,
        p.severity,
        p.action,
        p.enabled,
      ]
    );
  }
}

export async function getDb(): Promise<SqlClient> {
  if (!dbState.initializedPromise) {
    dbState.initializedPromise = runSchemaAndSeed();
  }
  await dbState.initializedPromise;
  return getRawClient();
}

/**
 * Serializes evaluation & commit transactions per recipient so concurrent
 * agent requests cannot race past each other (preventing TOCTOU mosaic leaks).
 */
export async function withRecipientTransactionLock<T>(
  recipientId: string,
  fn: (client: SqlClient) => Promise<T>
): Promise<T> {
  const locks = dbState.recipientLocks!;
  const previous = locks.get(recipientId) ?? Promise.resolve();

  let releaseCurrent!: () => void;
  const currentGate = new Promise<void>((resolve) => {
    releaseCurrent = resolve;
  });

  const chained = previous.then(() => currentGate);
  locks.set(recipientId, chained);

  await previous;
  const client = await getDb();

  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback errors if connection is already aborted
    }
    throw err;
  } finally {
    releaseCurrent();
    if (locks.get(recipientId) === chained) {
      locks.delete(recipientId);
    }
  }
}

export async function resetAllStateForTesting(): Promise<void> {
  const client = await getDb();
  await client.query("DELETE FROM knowledge_facts");
  await client.query("DELETE FROM disclosures");
}
