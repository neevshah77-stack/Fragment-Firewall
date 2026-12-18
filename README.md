# Fragment Firewall — Stateful Protection Against Cumulative AI Data Leakage

A stateful security gateway prototype that intercepts outbound AI agent communications, tracks recipient-specific disclosure histories in PostgreSQL, evaluates cumulative mosaic inference risks using knowledge graphs and deterministic policies, and serializes concurrent agent releases via recipient-scoped transactional authorization.

## Implemented Capabilities

- **Live Outbound Interceptor (`/`)**: Inspects messages across agents (`Agent-Logistics`, `Agent-Briefing`, `Agent-Finance`, `Agent-SecOps`, etc.) and channels (`slack`, `email`, `jira`, `webhook`). Compares conventional stateless DLP against Fragment Firewall in real time.
- **Interactive Recipient Inference Graph**: Visualizes recipient-specific cumulative knowledge graphs (Prior Disclosed Fragments, New Candidate Fragments, Context Anchors, and Inferred Secret Violations) with pan/zoom and node provenance inspection.
- **Rewrite & Re-Evaluation Pipeline**: Minimal fragment redaction (`REWRITE_IF_POSSIBLE` or policy `REWRITE` action) followed by automatic graph re-evaluation before release.
- **Transactional Concurrency Control**: Recipient-scoped serialized transaction locking (`withRecipientTransactionLock`) prevents simultaneous agents from racing past cumulative policies (live **Simulate 2-Agent Race** action included).
- **Cross-Agent Disclosure Ledger (`/disclosures`)**: Per-recipient exposure index, cross-agent/channel history table, filter controls, and explainable audit inspector.
- **Deterministic Policy Rules (`/policies`)**: Enable/disable or create new inference rules specifying required fragment categories, threshold count, shared context linking, severity, and enforcement action.
- **Comparative Benchmark (`/benchmark`)**: Executes multi-agent mosaic chains, concurrent race tests, and benign operational traffic against both Conventional Stateless DLP and Fragment Firewall.

## Stack & Persistence

- **Framework**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Database**: PostgreSQL (`pg` when `DATABASE_URL` is configured, or embedded `@electric-sql/pglite` backed to `.data/pglite` out-of-the-box with zero external setup)
- **Extraction**: Deterministic structured entity/relation extractor with optional OpenAI structured JSON mode (`OPENAI_API_KEY`)
- **Testing**: Vitest (`npm test`) and Playwright (`npm run test:e2e`)

## Commands

```bash
npm install
npm run typecheck
npm test
npm run build
npm run dev
```
