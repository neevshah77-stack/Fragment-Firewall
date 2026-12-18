# Fragment Firewall — Stateful Protection Against Cumulative AI Data Leakage

One recipient can combine harmless-looking updates from different AI agents into a secret. Fragment Firewall compares an outgoing message with that recipient’s committed facts. The interactive demo runs the actual gateway using synthetic text. Slack, Jira, email and webhook delivery are simulated.

## Run locally

Install dependencies with `npm ci`. To run a disposable presentation on Windows, use a new PowerShell window in this checkout.

```powershell
$env:FRAGMENT_FIREWALL_TEST_MEMORY = "1"
$env:DATABASE_URL = ""
$env:OPENAI_API_KEY = ""
npm run build
npm run start -- -H 127.0.0.1 -p 3002
```

Open [the interactive demo](http://127.0.0.1:3002/). No API key is required. Memory mode takes precedence over a database URL and loses its contents when the process stops.

For development, `npm run dev` uses the same storage selection. With memory mode off and no configured `DATABASE_URL`, embedded PGlite persists under `.data/pglite`. A configured URL selects PostgreSQL. Use only a database intended for this app. Do not share a PGlite data directory between processes. Fonts come from the installed Next.js package.

## Present in one minute

1. **0–20 s** · Start Defence logistics. Follow the Slack unit and Jira location into recipient knowledge. The standalone filter passes the last email. The default policy blocks the combined schedule and withholds the time.
2. **20–35 s** · Choose **Compare recipients**. The identical proposal gets evaluated twice. Show the starting knowledge and verdict in each column.
3. **35–48 s** · Close the dialog and open **View evidence**. Select the time node and toggle **Policy path** to isolate the contributing facts.
4. **48–60 s** · Choose Financial acquisition and **Instant**. Point out the redacted phrase, preserved Thursday review and re-evaluated release.

The three presets use the enabled rules. Replay shows the current run without issuing duplicate writes. Restart evaluates against a new synthetic recipient. Interrupted runs may retain already submitted steps in the demo ledger.

## Workspaces

- **Interactive demo** at `/` supports paced playback, pause, manual steps, instant execution, isolated comparisons and evidence inspection.
- **Gateway console** at `/console` supports manual messages, presets, per-recipient history, graph inspection and a simultaneous two-agent simulation. Full presets append to the selected recipient’s history. Only an explicit, confirmed reset clears a recipient. The race uses a fresh synthetic recipient.
- **Disclosure ledger** at `/disclosures` separates gateway, demo and race, and benchmark activity. Search operates on the latest 120 records matching the server filters. The exposure index is a capped activity score.
- **Policy rules** at `/policies` supports creation, enablement and disabling of rules. Rules check distinct categories and optionally require connected facts. Audit-only mode releases even when a rule matches.
- **Benchmark** at `/benchmark` measures the synthetic suite against the built-in single-message filter. The three final disclosure steps, concurrent pair and two benign messages are scored separately. Decision latency excludes persistence and UI delays. The engine reports a 1 ms minimum.

## Boundaries and data handling

- Use synthetic input only. The audit ledger stores original text, even after a block or rewrite. This prototype has no authentication. Keep the server on loopback.
- Deterministic extraction uses patterns and can miss sensitive information, including written-out dates. Manual evaluation can opt into sending input to OpenAI when `OPENAI_API_KEY` is configured. The recorded extractor identifies the engine actually used.
- Per-recipient authorization serializes requests inside one server process. The race display does not measure lock wait times or establish multi-process coordination.
- The API still accepts single and concurrent requests at `POST /api/evaluate`. Each result also returns the facts actually committed by that request. `GET /api/graph?view=latest` displays the latest proposal against prior facts. `GET /api/disclosures` accepts an optional `scope` of `gateway`, `demo` or `benchmark`. The unfiltered API still returns all activity.
- **Reset safety change** · `DELETE /api/disclosures` requires a `recipientId` query parameter on persistent storage. The unscoped test reset is restricted to disposable memory. Synthetic runs use unique recipient IDs and leave prior histories intact.

## Verify

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

Vitest uses disposable in-memory PGlite. Playwright starts a separate production server on `127.0.0.1:3217` in memory mode and refuses to reuse a running server. Use installed Chrome or set `PLAYWRIGHT_USE_BUNDLED=1` with Playwright Chromium installed. Screenshots are written to `test-results/screens`.
