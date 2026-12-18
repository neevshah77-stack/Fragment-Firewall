"use client";
import { useState } from "react";
import { ArrowRight, Check, Plus, ShieldCheck } from "lucide-react";
import { PageTitle } from "@/components/AppShell";
import { Modal } from "@/components/Modal";
import { SeverityBadge } from "@/components/StatusBadge";
import { useResource } from "@/components/useResource";
import { category, errorText, request, secretName, send, sentence } from "@/lib/display";
import { categories, PolicySchema } from "@/lib/policySchema";
import type { FactCategory, PolicyRule } from "@/lib/types";
import { DEFAULT_POLICIES, SCENARIO_PRESETS } from "@/lib/firewall/presets";

const load = (url: string, signal: AbortSignal) => request<{ policies: PolicyRule[] }>(url, { signal });

function RuleForm({
  policies,
  close,
  saved,
}: {
  policies: PolicyRule[];
  close: () => void;
  saved: () => void;
}) {
  const [cats, setCats] = useState<FactCategory[]>(["unit", "location", "mission_objective"]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    const parsed = PolicySchema.safeParse({
      ...Object.fromEntries(values),
      requiredCategories: cats,
      minDistinctCategories: Number(values.get("threshold")),
      requireSharedContext: values.has("shared"),
      enabled: true,
    });
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => i.message).join(" "));
      return;
    }
    if (policies.some((p) => p.code.toLowerCase() === parsed.data.code.toLowerCase())) {
      setError("This policy code is already in use.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await send("/api/policies", parsed.data);
      saved();
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  }
  return (
    <Modal
      title="New policy rule"
      onClose={() => {
        if (!saving) close();
      }}
    >
      <form className="stack" onSubmit={submit}>
        <div className="pair">
          <label>
            Policy code
            <input
              required
              name="code"
              defaultValue={`POL-${String(policies.length + 1).padStart(2, "0")}`}
            />
          </label>
          <label>
            Policy name
            <input required name="name" placeholder="Mission profile" />
          </label>
          <label>
            Secret identifier
            <input required name="inferredSecret" placeholder="MISSION_PROFILE" />
          </label>
          <label>
            Domain
            <input required name="domain" defaultValue="Defence Operations" />
          </label>
          <label>
            Severity
            <select name="severity">
              <option>CRITICAL</option>
              <option>HIGH</option>
              <option>MEDIUM</option>
            </select>
          </label>
          <label>
            Enforcement action
            <select name="action">
              <option>BLOCK</option>
              <option>REWRITE</option>
            </select>
          </label>
        </div>
        <label>
          Description
          <textarea
            name="description"
            required
            rows={2}
            placeholder="Which combination of facts should the gateway protect?"
          />
        </label>
        <fieldset>
          <legend>Required categories · Choose at least two</legend>
          <div className="category-picker">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                className="btn"
                aria-pressed={cats.includes(c)}
                onClick={() => setCats(cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c])}
              >
                {cats.includes(c) && <Check />}
                {category(c)}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="pair">
          <label>
            Threshold (2–5)
            <input type="number" min={2} max={5} required defaultValue={3} name="threshold" />
          </label>
          <label className="check-label">
            <input defaultChecked type="checkbox" name="shared" />
            Require shared context
          </label>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="actions end">
          <button type="button" className="btn" onClick={close} disabled={saving}>
            Cancel
          </button>
          <button className="btn primary" disabled={saving} type="submit">
            {saving ? "Saving…" : "Save policy"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Policies() {
  const { data, refresh, error, loading } = useResource("/api/policies", load);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  async function toggle(policy: PolicyRule) {
    setBusy(true);
    setFailure("");
    try {
      await send("/api/policies", { id: policy.id, enabled: !policy.enabled }, undefined, "PATCH");
      refresh();
    } catch (err) {
      setFailure(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageTitle
        title="Policy rules"
        description="Choose which facts can reveal a protected secret and how the gateway responds."
      >
        <button className="btn primary" onClick={() => setEditing(true)} disabled={!data || busy}>
          <Plus />
          New policy rule
        </button>
      </PageTitle>
      <div className="stack">
        {(failure || error) && (
          <div role="alert">
            {failure || error}{" "}
            <button className="btn" onClick={refresh}>
              Retry
            </button>
          </div>
        )}
        {loading && <p role="status">Loading rules…</p>}
        {data && (
          <div className="between muted small">
            <span className="row">
              <ShieldCheck />
              {data.policies.filter((p) => p.enabled).length} of {data.policies.length} rules enabled
            </span>
            Changes apply to future evaluations, including demos.
          </div>
        )}
        {data?.policies.map((p) => {
          const example = SCENARIO_PRESETS.find((s) =>
            [
              ["defence-mosaic", "pol_01"],
              ["mnpi-rewrite", "pol_02"],
              ["zeroday-race", "pol_04"],
            ].some(([sid, pid]) => s.id === sid && pid === p.id),
          );
          const standard = DEFAULT_POLICIES.find((r) => r.id === p.id);
          return (
            <article className="panel policy" key={p.id}>
              <div className="between">
                <div className="row wrap">
                  <code>{p.code}</code>
                  <h2>{p.name}</h2>
                  <SeverityBadge severity={p.severity} />
                </div>
                <button
                  role="switch"
                  aria-checked={p.enabled}
                  aria-label={`Enable ${p.code}`}
                  className="switch"
                  disabled={busy}
                  onClick={() => toggle(p)}
                >
                  <span />
                  {p.enabled ? "Enabled" : "Disabled"}
                </button>
              </div>
              <div className="rule-flow">
                {p.requiredCategories.map((cat, i) => (
                  <span className="row" key={cat}>
                    {i > 0 && <Plus />}
                    <span>{category(cat)}</span>
                  </span>
                ))}
                <ArrowRight />
                <strong>{secretName(p.inferredSecret)}</strong>
                <ArrowRight />
                <strong className={p.action === "BLOCK" ? "danger-text" : "warning"}>
                  {sentence(p.action)}
                </strong>
              </div>
              <div className="between">
                <span className="muted">
                  {p.domain} · At least {p.minDistinctCategories} of {p.requiredCategories.length} categories
                  · {p.requireSharedContext ? "Shared context required" : "Anywhere in recipient history"}
                </span>
              </div>
              <details>
                <summary>Rule details{example ? " and example" : ""}</summary>
                <p>{p.description}</p>
                <code>{p.inferredSecret}</code>
                <p>
                  {p.requireSharedContext
                    ? "The facts must be linked through a shared subject or related entity."
                    : "The facts can refer to unrelated subjects if the recipient is the same."}{" "}
                  At least one matching fact must come from the new message.
                </p>
                {example && standard?.inferredSecret === p.inferredSecret && (
                  <ol className="steps">
                    {example.steps.map((s) => (
                      <li key={s.sessionId}>
                        <strong>{s.agentId}</strong> · {s.message}
                      </li>
                    ))}
                  </ol>
                )}
              </details>
            </article>
          );
        })}
      </div>
      {editing && data && (
        <RuleForm
          policies={data.policies}
          close={() => setEditing(false)}
          saved={() => {
            setEditing(false);
            refresh();
          }}
        />
      )}
    </>
  );
}
