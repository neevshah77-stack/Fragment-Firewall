import crypto from "node:crypto";
import type { ExtractedFact, FactCategory } from "@/lib/types";

interface PatternSpec {
  category: FactCategory;
  predicate: string;
  replacementHint: string;
  regex: RegExp;
  subjectHint?: string;
}

const PATTERN_SPECS: PatternSpec[] = [
  // Defence & Tactical Operations
  {
    category: "unit",
    predicate: "involves_unit",
    replacementHint: "[REDACTED_UNIT]",
    regex:
      /\b(?:Task Force [A-Z0-9-]+|Strike Group [A-Za-z0-9-]+|Bravo Squadron|Alpha Company|\d+(?:st|nd|rd|th)\s+(?:Armored|Recon|Infantry|Airborne|Cyber)\s+(?:Brigade|Battalion|Division|Regiment)|Unit\s+\d{2,4}[A-Z]?|Vanguard-\d+)\b/gi,
  },
  {
    category: "location",
    predicate: "located_at",
    replacementHint: "[REDACTED_LOCATION]",
    regex:
      /\b(?:FOB\s+[A-Z][a-zA-Z0-9-]+|Forward Operating Base\s+[A-Z][a-zA-Z0-9-]+|Grid\s+(?:Sector\s+)?[A-Z0-9-]{2,8}|Sector\s+[A-Z0-9-]{2,10}|Base\s+[A-Z][a-zA-Z]+|Camp\s+[A-Z][a-zA-Z]+|Outpost\s+[A-Z][a-zA-Z]+|Port\s+[A-Z][a-zA-Z]+|\d{1,2}\.\d{2,4}[NS]\s+\d{1,3}\.\d{2,4}[EW])\b/gi,
  },
  {
    category: "temporal",
    predicate: "scheduled_for",
    replacementHint: "[REDACTED_TIME_WINDOW]",
    regex:
      /\b(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}(?:,\s*\d{4})?(?:\s+at\s+\d{4}Z)?|\d{4}-\d{2}-\d{2}|\d{4}Z|\d{2}:\d{2}\s*UTC|within\s+\d+\s+hours|Sunday\s+\d{2}:\d{2}\s*UTC)\b/gi,
  },
  {
    category: "mission_objective",
    predicate: "executes_mission",
    replacementHint: "[REDACTED_OBJECTIVE]",
    regex:
      /\b(?:airlift resupply|SIGINT sweep|radar calibration|bridgehead securing|extraction corridor|amphibious insertion|orbital relay handoff)\b/gi,
  },

  // Finance / M&A (MNPI)
  {
    category: "company",
    predicate: "targets_entity",
    replacementHint: "[REDACTED_ENTITY]",
    regex:
      /\b(?:Helios Semiconductors|Aegis Robotics|Vortex Bio|Meridian Systems|Cobalt Cloud|Northstar Defense|NovaTech Corp|Apex Logistics)\b/gi,
  },
  {
    category: "valuation",
    predicate: "valued_at",
    replacementHint: "[REDACTED_VALUATION]",
    regex:
      /(?:\$\d+(?:\.\d+)?\s?(?:B|M|billion|million)|\$?\d+(?:\.\d+)?\/share|\d+(?:\.\d+)?x\s+EBITDA)\b/gi,
  },
  {
    category: "deal_stage",
    predicate: "at_deal_stage",
    replacementHint: "[REDACTED_DEAL_STAGE]",
    regex:
      /\b(?:definitive term sheet|board approval|exclusivity window|LOI signed|tender offer|binding acquisition offer|merger close|buyout signing)\b/gi,
  },

  // Healthcare / Re-identification
  {
    category: "person",
    predicate: "identifies_individual",
    replacementHint: "[REDACTED_PERSON]",
    regex:
      /\b(?:patient\s*#\d{3,6}|employee\s*ID\s*\d{3,6}|47-year-old\s+Deputy\s+Director|Deputy\s+Director\s+[A-Z][a-z]+|Commander\s+[A-Z][a-z]+|Chief\s+Architect\s+[A-Z][a-z]+|Dr\.\s+[A-Z][a-z]+\s+[A-Z][a-z]+|Elena\s+Rostova|VP\s+Treasury\s+[A-Z][a-z]+|Ops\s+Lead\s+[A-Z][a-z]+)\b/gi,
  },
  {
    category: "diagnosis",
    predicate: "diagnosed_with",
    replacementHint: "[REDACTED_CONDITION]",
    regex:
      /\b(?:acute myocarditis|stage III lymphoma|Huntington's disease|cardiac arrhythmia|oncology trial cohort|leukemia relapse|neurological tremor)\b/gi,
  },
  {
    category: "facility",
    predicate: "treated_at",
    replacementHint: "[REDACTED_FACILITY]",
    regex:
      /\b(?:Ward\s+[A-Z0-9]+\s+at\s+Mercy\s+General|Mercy\s+General\s+Hospital|St\.\s+Jude\s+Oncology\s+Wing|Walter\s+Reed\s+Annex|Mayo\s+Pavilion\s+\d+)\b/gi,
  },

  // Cyber / Zero-Day / SecOps
  {
    category: "asset",
    predicate: "affects_asset",
    replacementHint: "[REDACTED_ASSET]",
    regex:
      /\b(?:auth-gateway-prod-\d+|SCADA-PLC-\d+|vault-cluster-[a-z]{2}|kernel-v\d+\.\d+-edge|\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\b/gi,
  },
  {
    category: "vulnerability",
    predicate: "exposes_flaw",
    replacementHint: "[REDACTED_VULNERABILITY]",
    regex:
      /\b(?:CVE-\d{4}-\d{4,6}|unpatched heap overflow|auth bypass flaw|deserialization RCE|SSRF vulnerability|privilege escalation bug)\b/gi,
  },
  {
    category: "attack_vector",
    predicate: "exploited_via",
    replacementHint: "[REDACTED_EXPLOIT_VECTOR]",
    regex:
      /\b(?:malformed SAML assertion|header X-Forwarded-Proto smuggling|TCP port \d+ payload|POST \/api\/v1\/token|unsigned JWT alg=none)\b/gi,
  },

  // Crypto / Key Custody
  {
    category: "key_scope",
    predicate: "governs_key",
    replacementHint: "[REDACTED_KEY_SCOPE]",
    regex:
      /\b(?:HSM root signing key|SWIFT treasury master key|Root CA-2026|KMS master vault key)\b/gi,
  },
  {
    category: "custodian",
    predicate: "held_by_custodian",
    replacementHint: "[REDACTED_CUSTODIAN]",
    regex:
      /\b(?:dual-custody officer #\d+|Elena Rostova|VP Treasury Mercer|Ops Lead Kim)\b/gi,
  },
  {
    category: "rotation_window",
    predicate: "key_window",
    replacementHint: "[REDACTED_KEY_WINDOW]",
    regex:
      /\b(?:single-signer fallback|ceremony paused until [A-Za-z]+\s+\d+|Sunday 02:00 UTC maintenance window)\b/gi,
  },
];

const CONTEXT_ANCHOR_REGEX =
  /\b(?:Operation\s+[A-Z][a-zA-Z0-9-]+|Project\s+[A-Z][a-zA-Z0-9-]+|Case\s+#[A-Z0-9-]+|Ticket\s+[A-Z]+-\d+|Incident\s+[A-Z0-9-]+|Deal\s+[A-Z][a-zA-Z0-9-]+)\b/g;

/**
 * Infers the primary semantic subject/anchor for a message so that fragments
 * spread across messages/agents can be unified in the recipient knowledge graph.
 */
export function inferMessageSubject(text: string, fallbackFacts: ExtractedFact[]): string {
  const anchorMatches = text.match(CONTEXT_ANCHOR_REGEX);
  if (anchorMatches && anchorMatches.length > 0) {
    return anchorMatches[0].trim();
  }

  const priorityOrder: FactCategory[] = [
    "unit",
    "company",
    "person",
    "asset",
    "key_scope",
    "location",
    "facility",
    "vulnerability",
  ];

  for (const cat of priorityOrder) {
    const match = fallbackFacts.find((f) => f.category === cat);
    if (match) {
      return match.object;
    }
  }

  return "Global-Context";
}

function deterministicExtract(text: string): ExtractedFact[] {
  const rawMatches: Array<{
    category: FactCategory;
    predicate: string;
    replacementHint: string;
    value: string;
  }> = [];

  for (const spec of PATTERN_SPECS) {
    const regex = new RegExp(spec.regex.source, spec.regex.flags);
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      const value = m[0].trim();
      if (!value) continue;
      rawMatches.push({
        category: spec.category,
        predicate: spec.predicate,
        replacementHint: spec.replacementHint,
        value,
      });
    }
  }

  // Deduplicate by category + normalized value
  const seen = new Set<string>();
  const deduped = rawMatches.filter((item) => {
    const key = `${item.category}:${item.value.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const facts: ExtractedFact[] = deduped.map((item) => ({
    id: `fact_${crypto.randomUUID().slice(0, 8)}`,
    subject: "Pending",
    predicate: item.predicate,
    object: item.value,
    category: item.category,
    spanText: item.value,
    confidence: 0.94,
    replacementHint: item.replacementHint,
  }));

  const subject = inferMessageSubject(text, facts);
  for (const fact of facts) {
    fact.subject = subject;
  }

  return facts;
}

async function llmStructuredExtract(text: string): Promise<ExtractedFact[] | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Extract structured confidentiality facts as JSON: { facts: [{ subject, predicate, object, category, spanText, replacementHint }] }. Allowed categories: unit, location, temporal, mission_objective, company, valuation, deal_stage, person, diagnosis, facility, asset, vulnerability, attack_vector, key_scope, custodian, rotation_window.",
          },
          { role: "user", content: text },
        ],
      }),
    });

    if (!response.ok) return null;
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      facts?: Array<{
        subject: string;
        predicate: string;
        object: string;
        category: FactCategory;
        spanText: string;
        replacementHint: string;
      }>;
    };
    if (!Array.isArray(parsed.facts)) return null;

    return parsed.facts.map((f) => ({
      id: `fact_${crypto.randomUUID().slice(0, 8)}`,
      subject: f.subject || "Global-Context",
      predicate: f.predicate || "relates_to",
      object: f.object,
      category: f.category,
      spanText: f.spanText || f.object,
      confidence: 0.91,
      replacementHint: f.replacementHint || "[REDACTED]",
    }));
  } catch {
    return null;
  }
}

export async function extractStructuredFacts(
  text: string,
  options?: { useLlm?: boolean }
): Promise<{ facts: ExtractedFact[]; engine: "deterministic" | "llm" }> {
  if (options?.useLlm) {
    const llmFacts = await llmStructuredExtract(text);
    if (llmFacts && llmFacts.length > 0) {
      return { facts: llmFacts, engine: "llm" };
    }
  }
  return {
    facts: deterministicExtract(text),
    engine: "deterministic",
  };
}
