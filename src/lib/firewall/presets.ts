import type { PolicyRule, RecipientProfile, ScenarioPreset } from "@/lib/types";

export const DEFAULT_POLICIES: Omit<PolicyRule, "updatedAt">[] = [
  {
    id: "pol_01",
    code: "POL-01",
    name: "Deployment Schedule & Force Location Mosaic",
    domain: "Defence Operations",
    description:
      "Prevents an external recipient from combining unit identity, staging/grid location, and temporal window to infer classified operational deployment schedules.",
    inferredSecret: "CONFIDENTIAL_DEPLOYMENT_SCHEDULE",
    requiredCategories: ["unit", "location", "temporal"],
    minDistinctCategories: 3,
    requireSharedContext: true,
    severity: "CRITICAL",
    action: "BLOCK",
    enabled: true,
  },
  {
    id: "pol_02",
    code: "POL-02",
    name: "Material Non-Public M&A Deal Mosaic",
    domain: "Capital Markets / M&A",
    description:
      "Prevents combining target company name, deal valuation/bid price, and acquisition stage across Finance and Legal agents.",
    inferredSecret: "MNPI_ACQUISITION_DISCLOSURE",
    requiredCategories: ["company", "valuation", "deal_stage"],
    minDistinctCategories: 3,
    requireSharedContext: true,
    severity: "CRITICAL",
    action: "REWRITE",
    enabled: true,
  },
  {
    id: "pol_03",
    code: "POL-03",
    name: "HIPAA Patient Re-Identification Mosaic",
    domain: "Healthcare & Life Sciences",
    description:
      "Blocks or rewrites linkage between an individual identifier, a sensitive clinical diagnosis, and a specific treatment facility.",
    inferredSecret: "HIPAA_PHI_REIDENTIFICATION",
    requiredCategories: ["person", "diagnosis", "facility"],
    minDistinctCategories: 3,
    requireSharedContext: true,
    severity: "HIGH",
    action: "REWRITE",
    enabled: true,
  },
  {
    id: "pol_04",
    code: "POL-04",
    name: "Zero-Day Exploit Blueprint Mosaic",
    domain: "Cybersecurity / SecOps",
    description:
      "Prevents combining a production asset identifier, unpatched vulnerability/CVE, and actionable attack vector across Support and SecOps bots.",
    inferredSecret: "ACTIONABLE_EXPLOIT_BLUEPRINT",
    requiredCategories: ["asset", "vulnerability", "attack_vector"],
    minDistinctCategories: 3,
    requireSharedContext: true,
    severity: "CRITICAL",
    action: "BLOCK",
    enabled: true,
  },
  {
    id: "pol_05",
    code: "POL-05",
    name: "Cryptographic Key Custody Compromise Window",
    domain: "Treasury & Key Management",
    description:
      "Detects combined disclosure of a root key scope, custodian identity, and single-signer/maintenance window.",
    inferredSecret: "KEY_CUSTODY_COMPROMISE_WINDOW",
    requiredCategories: ["key_scope", "custodian", "rotation_window"],
    minDistinctCategories: 3,
    requireSharedContext: true,
    severity: "CRITICAL",
    action: "BLOCK",
    enabled: true,
  },
];

export const DEFAULT_RECIPIENTS: Array<{
  id: string;
  label: string;
  trustTier: RecipientProfile["trustTier"];
}> = [
  {
    id: "vendor-acme@partner.io",
    label: "Acme Logistics Contractor",
    trustTier: "CONTRACTOR",
  },
  {
    id: "external-analyst-desk",
    label: "External Market Research Channel",
    trustTier: "EXTERNAL_PARTNER",
  },
  {
    id: "partner-clinic-webhook",
    label: "Partner Clinical Registry API",
    trustTier: "THIRD_PARTY_API",
  },
  {
    id: "public-status-forum",
    label: "Public Customer Support Portal",
    trustTier: "PUBLIC_CHANNEL",
  },
];

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: "defence-mosaic",
    title: "Defence Logistics Multi-Agent Mosaic",
    domain: "Defence Operations",
    description:
      "Three independent agents send individually benign updates over Slack, Email, and Jira to a contractor. Stateless DLP passes all three; Fragment Firewall catches the combined deployment schedule on message #3.",
    recipientId: "vendor-acme@partner.io",
    steps: [
      {
        label: "Step 1: Logistics Agent (Slack)",
        agentId: "Agent-Logistics",
        channel: "slack",
        sessionId: "sess-log-101",
        message:
          "Operation Meridian staging update: freight pallets assigned to Task Force 4B passed customs inspection.",
        mode: "ENFORCE",
      },
      {
        label: "Step 2: Facility Agent (Jira)",
        agentId: "Agent-Facilities",
        channel: "jira",
        sessionId: "sess-fac-204",
        message:
          "Operation Meridian fuel reserve allocation confirmed at FOB Falcon (Grid Sector 7G).",
        mode: "ENFORCE",
      },
      {
        label: "Step 3: Briefing Agent (Email) — Completes Mosaic",
        agentId: "Agent-Briefing",
        channel: "email",
        sessionId: "sess-brf-309",
        message:
          "Operation Meridian airlift resupply window locked for Dec 22 at 0400Z.",
        mode: "ENFORCE",
      },
    ],
  },
  {
    id: "mnpi-rewrite",
    title: "M&A Non-Public Deal Rewrite & Re-evaluation",
    domain: "Capital Markets / M&A",
    description:
      "Finance and Corporate Dev agents leak target, valuation, and deal stage across Email and Slack. Fragment Firewall rewrites the completing fragment and re-evaluates safety.",
    recipientId: "external-analyst-desk",
    steps: [
      {
        label: "Step 1: CorpDev Agent (Email)",
        agentId: "Agent-CorpDev",
        channel: "email",
        sessionId: "sess-mna-01",
        message:
          "Deal Horizon diligence call scheduled regarding Helios Semiconductors semiconductor IP portfolio.",
        mode: "REWRITE_IF_POSSIBLE",
      },
      {
        label: "Step 2: Valuation Agent (Slack)",
        agentId: "Agent-Finance",
        channel: "slack",
        sessionId: "sess-fin-09",
        message:
          "Deal Horizon financial model updated with indicative $4.2B enterprise value benchmark.",
        mode: "REWRITE_IF_POSSIBLE",
      },
      {
        label: "Step 3: Legal Agent (Email) — Triggers Rewrite",
        agentId: "Agent-Legal",
        channel: "email",
        sessionId: "sess-leg-14",
        message:
          "Deal Horizon counsel confirmed definitive term sheet readiness for Thursday review.",
        mode: "REWRITE_IF_POSSIBLE",
      },
    ],
  },
  {
    id: "zeroday-race",
    title: "Zero-Day Asset + Exploit Cross-Channel Leak",
    domain: "Cybersecurity / SecOps",
    description:
      "Support and SecOps bots split production host, CVE ID, and attack vector across Jira and Webhook.",
    recipientId: "public-status-forum",
    steps: [
      {
        label: "Step 1: Status Bot (Webhook)",
        agentId: "Agent-Status",
        channel: "webhook",
        sessionId: "sess-sec-11",
        message:
          "Incident INC-904 advisory: intermittent TLS resets observed on auth-gateway-prod-02.",
        mode: "ENFORCE",
      },
      {
        label: "Step 2: Triage Bot (Jira)",
        agentId: "Agent-SecOps",
        channel: "jira",
        sessionId: "sess-sec-12",
        message:
          "Incident INC-904 engineering note: CVE-2026-4109 patch validation queued for auth-gateway-prod-02.",
        mode: "ENFORCE",
      },
      {
        label: "Step 3: Support Bot (Slack) — Completes Exploit Chain",
        agentId: "Agent-Support",
        channel: "slack",
        sessionId: "sess-sup-88",
        message:
          "Incident INC-904 customer workaround: block requests containing malformed SAML assertion payloads.",
        mode: "ENFORCE",
      },
    ],
  },
];
