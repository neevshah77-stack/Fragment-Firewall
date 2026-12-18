"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SeverityBadge } from "@/components/StatusBadge";
import type {
  FactCategory,
  PolicyAction,
  PolicyRule,
  PolicySeverity,
} from "@/lib/types";

const ALL_CATEGORIES: FactCategory[] = [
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
];

export default function PoliciesPage() {
  const [policies, setPolicies] = useState<PolicyRule[]>([]);
  const [showForm, setShowForm] = useState(false);

  const [code, setCode] = useState("POL-06");
  const [name, setName] = useState("Mission Objective + Unit + Location Mosaic");
  const [domain, setDomain] = useState("Defence Operations");
  const [inferredSecret, setInferredSecret] = useState(
    "CLASSIFIED_MISSION_PROFILE"
  );
  const [description, setDescription] = useState(
    "Prevents disclosure of tactical mission objective alongside unit and grid location."
  );
  const [selectedCategories, setSelectedCategories] = useState<FactCategory[]>([
    "unit",
    "location",
    "mission_objective",
  ]);
  const [minDistinct, setMinDistinct] = useState(3);
  const [requireSharedContext, setRequireSharedContext] = useState(true);
  const [severity, setSeverity] = useState<PolicySeverity>("CRITICAL");
  const [action, setAction] = useState<PolicyAction>("BLOCK");
  const [saving, setSaving] = useState(false);

  const loadPolicies = useCallback(async () => {
    const res = await fetch("/api/policies");
    if (res.ok) {
      const data = (await res.json()) as { policies: PolicyRule[] };
      setPolicies(data.policies);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await loadPolicies();
    })();
    return () => {
      active = false;
    };
  }, [loadPolicies]);

  const handleToggle = async (policy: PolicyRule) => {
    await fetch("/api/policies", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: policy.id, enabled: !policy.enabled }),
    });
    await loadPolicies();
  };

  const toggleCategory = (cat: FactCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCategories.length < 2) return;
    setSaving(true);
    try {
      const res = await fetch("/api/policies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          name,
          domain,
          description,
          inferredSecret,
          requiredCategories: selectedCategories,
          minDistinctCategories: Math.min(minDistinct, selectedCategories.length),
          requireSharedContext,
          severity,
          action,
          enabled: true,
        }),
      });
      if (res.ok) {
        setShowForm(false);
        await loadPolicies();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      pageTitle="Deterministic Inference Policies"
      pageSubtitle="Configure confidentiality graphs rules defining which combinations of fragments infer protected secrets across agents."
      headerRight={
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded bg-[#111318] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#272b36]"
        >
          <Plus className="h-3.5 w-3.5" />
          New Policy Rule
        </button>
      }
    >
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="mb-4 rounded border border-[#cdd0d5] bg-white p-4"
        >
          <div className="mb-3 border-b border-[#e2e4e9] pb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#111318]">
            Define Deterministic Mosaic Policy
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[#525866]">
                Policy Code
              </label>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                className="w-full rounded border border-[#cdd0d5] px-2.5 py-1.5 font-mono text-[12px]"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[#525866]">
                Policy Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full rounded border border-[#cdd0d5] px-2.5 py-1.5 text-[12px]"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[#525866]">
                Inferred Secret Identifier
              </label>
              <input
                value={inferredSecret}
                onChange={(e) => setInferredSecret(e.target.value)}
                required
                className="w-full rounded border border-[#cdd0d5] px-2.5 py-1.5 font-mono text-[12px]"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[#525866]">
                Domain
              </label>
              <input
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                required
                className="w-full rounded border border-[#cdd0d5] px-2.5 py-1.5 text-[12px]"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[#525866]">
                Severity
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as PolicySeverity)}
                className="w-full rounded border border-[#cdd0d5] px-2.5 py-1.5 font-mono text-[12px]"
              >
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[#525866]">
                Default Enforcement Action
              </label>
              <select
                value={action}
                onChange={(e) => setAction(e.target.value as PolicyAction)}
                className="w-full rounded border border-[#cdd0d5] px-2.5 py-1.5 font-mono text-[12px]"
              >
                <option value="BLOCK">BLOCK</option>
                <option value="REWRITE">REWRITE</option>
              </select>
            </div>
          </div>

          <div className="mt-3">
            <label className="mb-1 block font-mono text-[10px] uppercase text-[#525866]">
              Description
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="w-full rounded border border-[#cdd0d5] px-2.5 py-1.5 text-[12px]"
            />
          </div>

          <div className="mt-3">
            <label className="mb-1.5 block font-mono text-[10px] uppercase text-[#525866]">
              Required Fragment Categories (Select 2+)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_CATEGORIES.map((cat) => {
                const active = selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`rounded border px-2 py-1 font-mono text-[11px] ${
                      active
                        ? "border-[#111318] bg-[#111318] text-white"
                        : "border-[#e2e4e9] bg-[#f8f9fb] text-[#525866]"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e4e9] pt-3">
            <div className="flex items-center gap-4 text-[12px]">
              <label className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-[#525866]">
                  Min Categories Threshold:
                </span>
                <input
                  type="number"
                  min={2}
                  max={5}
                  value={minDistinct}
                  onChange={(e) => setMinDistinct(Number(e.target.value))}
                  className="w-16 rounded border border-[#cdd0d5] px-2 py-1 font-mono text-[12px]"
                />
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={requireSharedContext}
                  onChange={(e) => setRequireSharedContext(e.target.checked)}
                />
                <span className="text-[12px] text-[#383e4a]">
                  Require shared graph entity/context
                </span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded border border-[#cdd0d5] px-3 py-1.5 text-[12px] text-[#525866]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || selectedCategories.length < 2}
                className="rounded bg-[#111318] px-4 py-1.5 text-[12px] font-medium text-white disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Policy"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Policy Rules Grid */}
      <div className="space-y-3">
        {policies.map((pol) => (
          <div
            key={pol.id}
            className={`rounded border bg-white p-4 transition-opacity ${
              pol.enabled
                ? "border-[#e2e4e9]"
                : "border-[#e2e4e9] opacity-60"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[12px] font-bold text-[#111318]">
                    {pol.code}
                  </span>
                  <h2 className="text-[14px] font-semibold text-[#111318]">
                    {pol.name}
                  </h2>
                  <SeverityBadge severity={pol.severity} />
                  <span className="rounded border border-[#e2e4e9] bg-[#f8f9fb] px-2 py-0.5 font-mono text-[10.5px] text-[#383e4a]">
                    ACTION: {pol.action}
                  </span>
                  <span className="font-mono text-[10.5px] text-[#7c828d]">
                    {pol.domain}
                  </span>
                </div>
                <p className="mt-1.5 text-[12.5px] text-[#525866]">
                  {pol.description}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleToggle(pol)}
                className={`inline-flex items-center gap-1.5 rounded border px-3 py-1 font-mono text-[11px] font-medium ${
                  pol.enabled
                    ? "border-[#bbf7d0] bg-[#f0fdf4] text-[#166534]"
                    : "border-[#cdd0d5] bg-[#f8f9fb] text-[#525866]"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {pol.enabled ? "ENABLED" : "DISABLED"}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#e2e4e9] pt-2.5 text-[11.5px]">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#7c828d]">
                Inference Rule:
              </span>
              {pol.requiredCategories.map((cat, idx) => (
                <React.Fragment key={cat}>
                  <span className="rounded border border-[#cdd0d5] bg-[#f8f9fb] px-2 py-0.5 font-mono text-[11px] text-[#111318]">
                    {cat}
                  </span>
                  {idx < pol.requiredCategories.length - 1 && (
                    <span className="font-mono text-[#7c828d]">+</span>
                  )}
                </React.Fragment>
              ))}
              <span className="font-mono text-[#7c828d]">=&gt;</span>
              <span className="rounded border border-[#fecaca] bg-[#fef2f2] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#991b1b]">
                {pol.inferredSecret}
              </span>
              <span className="ml-auto font-mono text-[10.5px] text-[#7c828d]">
                Threshold: {pol.minDistinctCategories} categories •{" "}
                {pol.requireSharedContext ? "Shared graph node" : "Recipient-wide"}
              </span>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
