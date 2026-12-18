"use client";
import { useState } from "react";
import { FileSearch, RefreshCw, RotateCcw, Search } from "lucide-react";
import { PageTitle } from "@/components/AppShell";
import { Evidence } from "@/components/Evidence";
import { ResetConfirmation } from "@/components/Modal";
import { StatelessBadge, VerdictBadge } from "@/components/StatusBadge";
import { useResource } from "@/components/useResource";
import { channels, errorText, formatTime, recipientName, request, scopeOf } from "@/lib/display";
import type { DisclosureRecord, RecipientProfile } from "@/lib/types";

async function loadLedger(query: string, signal: AbortSignal) {
  const [{ recipients }, { disclosures }] = await Promise.all([
    request<{ recipients: RecipientProfile[] }>("/api/recipients", { signal }),
    request<{ disclosures: DisclosureRecord[] }>(`/api/disclosures?${query}`, { signal }),
  ]);
  return { recipients, disclosures };
}
const scopes = { gateway: "Gateway", demo: "Demo & race", benchmark: "Benchmark" };
export default function Ledger() {
  const [scope, setScope] = useState("gateway");
  const [recipient, setRecipient] = useState("");
  const [verdict, setVerdict] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState("");
  const [confirm, setConfirm] = useState("");
  const [clearing, setClearing] = useState(false);
  const [failure, setFailure] = useState("");
  const query = new URLSearchParams({ scope, recipientId: recipient, verdict }).toString();
  const { data, loading, error, refresh } = useResource(query, loadLedger);
  const recipients = data?.recipients.filter((r) => scopeOf(r.id) === scope) ?? [];
  const visible = (data?.disclosures ?? []).filter((d) =>
    [d.agentId, d.channel, d.originalText, d.finalText, d.sessionId]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const record = visible.find((d) => d.id === selected) ?? visible[0];
  async function reset() {
    setClearing(true);
    setFailure("");
    setConfirm("");
    try {
      await request(`/api/disclosures?recipientId=${encodeURIComponent(confirm)}`, { method: "DELETE" });
      refresh();
    } catch (err) {
      setFailure(errorText(err));
    } finally {
      setClearing(false);
    }
  }
  return (
    <>
      <PageTitle
        title="Disclosure ledger"
        description="Investigate outbound attempts, released facts and the decisions behind them."
      >
        <button className="btn" onClick={refresh} disabled={loading || clearing}>
          <RefreshCw className={loading ? "spin" : ""} />
          Refresh
        </button>
      </PageTitle>
      <div className="stack">
        <div className="between">
          <div className="actions" aria-label="Activity source">
            {Object.entries(scopes).map(([id, label]) => (
              <button
                className="btn"
                aria-pressed={scope === id}
                key={id}
                onClick={() => {
                  setScope(id);
                  setRecipient("");
                  setSelected("");
                  setSearch("");
                  setVerdict("");
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <details className="exposure-help">
            <summary>How is exposure calculated?</summary>
            <p>
              Each committed fact adds 12 points, a rewrite adds 15 and a block adds 22, capped at 100. This
              activity index includes interventions and does not estimate a probability of leakage.
            </p>
          </details>
        </div>
        {(failure || error) && <div role="alert">{failure || error}</div>}
        {recipients.length > 0 && (
          <div className="exposures">
            {recipients.map((r) => (
              <section key={r.id} className="panel exposure">
                <div className="between">
                  <button
                    title={r.id}
                    className="recipient-filter"
                    onClick={() => setRecipient(recipient === r.id ? "" : r.id)}
                    aria-pressed={recipient === r.id}
                  >
                    {scope === "gateway" ? r.label : recipientName(r.id)}
                  </button>
                  <button
                    className="icon-btn"
                    disabled={!r.totalDisclosures || clearing}
                    aria-label={`Reset ${r.id}`}
                    title="Reset recipient"
                    onClick={() => setConfirm(r.id)}
                  >
                    <RotateCcw />
                  </button>
                </div>
                {scope === "gateway" && <span className="muted small">{r.id}</span>}
                <div className="between small">
                  <span>Exposure index</span>
                  <strong>{r.riskIndex}/100</strong>
                </div>
                <div className="track">
                  <i
                    style={{
                      width: `${r.riskIndex}%`,
                      background:
                        r.riskIndex >= 65
                          ? "var(--coral)"
                          : r.riskIndex >= 30
                            ? "var(--amber)"
                            : "var(--accent)",
                    }}
                  />
                </div>
                <div className="exposure-counts">
                  {r.committedFactCount} facts · {r.allowedCount} allowed · {r.rewrittenCount} rewritten ·{" "}
                  {r.blockedCount} blocked
                </div>
              </section>
            ))}
          </div>
        )}
        <div className="ledger-grid">
          <section className="panel">
            <div className="ledger-filters">
              <select
                aria-label="Filter by recipient"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
              >
                <option value="">All recipients</option>
                {recipients.map((r) => (
                  <option key={r.id} value={r.id}>
                    {recipientName(r.id)}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by verdict"
                value={verdict}
                onChange={(e) => setVerdict(e.target.value)}
              >
                <option value="">All verdicts</option>
                <option value="ALLOWED">Allowed</option>
                <option value="REWRITTEN">Rewritten</option>
                <option value="BLOCKED">Blocked</option>
              </select>
              <label className="search-box">
                <Search />
                <input
                  type="search"
                  aria-label="Search loaded records"
                  placeholder="Agent, channel or text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
            </div>
            <div className="ledger-count" role="status">
              {loading ? "Loading history…" : `${visible.length} matching records · Latest 120 per filter`}
            </div>
            <div className="records">
              {visible.map((d) => (
                <button
                  key={d.id}
                  className="history-item stack"
                  aria-pressed={d.id === record?.id}
                  onClick={() => {
                    setSelected(d.id);
                    if (window.innerWidth < 900)
                      document.getElementById("inspector")?.scrollIntoView({ block: "start" });
                  }}
                >
                  <span className="between">
                    <strong>
                      {d.agentId} · {channels[d.channel]}
                    </strong>
                    <time>{formatTime(d.createdAt)}</time>
                    <VerdictBadge verdict={d.verdict} />
                  </span>
                  <span className="summary">{d.finalText}</span>
                  <span className="between muted small">
                    <span>{recipientName(d.recipientId)}</span>
                    <StatelessBadge verdict={d.statelessVerdict} />
                    <code>{d.latencyMs} ms</code>
                  </span>
                </button>
              ))}
            </div>
            {!visible.length && !loading && (
              <p className="empty">No disclosures match this view. Try another activity source or filter.</p>
            )}
          </section>
          <aside className="panel" id="inspector">
            <div className="panel-head">
              <h2>
                <FileSearch />
                Disclosure inspector
              </h2>
            </div>
            {record ? (
              <div className="pad">
                <Evidence key={record.id} record={record} />
              </div>
            ) : (
              <p className="empty">Select a visible record to inspect its evidence.</p>
            )}
          </aside>
        </div>
      </div>
      {confirm && <ResetConfirmation id={confirm} onClose={() => setConfirm("")} onConfirm={reset} />}
    </>
  );
}
