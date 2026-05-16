# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Otacation is a Next.js 16 app (React 19, TypeScript 5.7, custom CSS) that serves as a local/internal portal for BestBrokers-driven broker onboarding research. It monitors the BestBrokers CFD Brokers page (`https://www.bestbrokers.com/cfd-brokers/`) as the ranking, broker-information, and CFD license/regulator source, derives a licensed CFD broker target pool from that page, and tracks mock automation runs through onboarding stages (official site → signup → email verification → profile → suitability → KYC → POA → deposit gate).

## Common Commands

```bash
# Dev server (http://127.0.0.1:3100)
npm run dev

# Build
npm run build

# Lint
npm run lint

# Unit tests (Vitest, src/**/*.test.ts)
npm run test
npm run test:watch

# E2E tests (Playwright, tests/e2e/)
npx playwright test

# Install Playwright Chromium browser
npm run playwright:install

# Run mock runner standalone
npm run runner:mock
```

## Architecture

### Database-backed Store (Current State)

Application state is accessed through `src/lib/store.ts` and persisted through Postgres using `src/lib/db.ts`. `src/lib/schema.sql` defines the tables; `src/lib/seed.ts` seeds an initial CFD broker snapshot and mock runs when the database is empty.

### Domain Model

The core types are in `src/lib/types.ts`:

- **BrokerTarget**: A broker in the licensed CFD broker pool (id, name, canonicalUrl, bestBrokersRank, CFD regulators in `jurisdictions`, etc.)
- **BestBrokersSnapshot**: The captured ranking source data
- **AutomationRun**: A single automation execution against one broker
- **FlowStep**: A stage within a run (e.g., "signup", "kyc")
- **HumanTask**: A checkpoint that requires operator intervention (email verification, CAPTCHA, etc.)
- **Artifact**: Output from a step (screenshot, HTML snapshot, etc.) — may be skipped if sensitive
- **ChangeRecord**: Detected changes in rankings or onboarding flow

### Runner & Privacy

`src/lib/runner.ts` provides `createMockRunnerEvents` and `materializeRunnerEvents`. The runner is **mock-only** — it generates synthetic events, not real Playwright browser sessions. `src/runner/mock-run.ts` is a standalone script to execute it outside the app.

`src/lib/privacy.ts` enforces the safety policy:
- Stages `kyc`, `poa`, and `suitability` are always flagged as sensitive.
- URL/label patterns matching identity/verification terms also trigger sensitivity.
- Sensitive screenshots are **not persisted**; artifacts are created with `privacy: "skipped-sensitive"` and a `skippedReason`.

### BestBrokers Integration

`src/lib/bestbrokers.ts` manages the source data. It has a fallback seed list of ~30 brokers with known official URLs. `fetchBestBrokersSnapshot` attempts to fetch live data from bestbrokers.com; on failure it falls back to the seed list. Broker IDs are derived from `slugifyBrokerName`.

### API Routes

All API routes read/write through `src/lib/store.ts`:

- `GET|POST /api/brokers` — Retrieve or refresh the BestBrokers snapshot
- `GET|POST /api/runs` — List runs or start a new mock run
- `GET /api/runs/[id]` — Run detail with steps, artifacts, and human tasks
- `GET /api/human-tasks` — List human tasks
- `POST /api/human-tasks/[id]/complete` — Mark a human task as completed
- `GET /api/changes` — List change records

### Frontend

`src/app/page.tsx` is a single-page dashboard rendered server-side that reads from the store directly (no client-side data fetching for the initial render). `src/components/action-panel.tsx` is a client component that triggers refresh/run actions via the API and reloads the page.

Styling is entirely in `src/app/globals.css` using CSS custom properties. No Tailwind or CSS-in-JS library is used. The theme is dark.

### Testing

- **Unit**: Vitest, `src/**/*.test.ts`. Tests runner logic, privacy policy, and bestbrokers utilities.
- **E2E**: Playwright, `tests/e2e/dashboard.spec.ts`. Tests the dashboard renders key sections. The Playwright config starts the dev server automatically if not running.

### Docker

`docker-compose.yml` provides Node 24 + Postgres 17. The app expects `DATABASE_URL` and `ARTIFACT_ROOT` environment variables. Port 3100 is exposed for the app, 5432 for Postgres.

## Important Constraints

- Do not implement real CAPTCHA bypass, Cloudflare evasion, or automated KYC/POA document submission. Those are explicitly human-assisted checkpoints.
- Do not persist raw screenshots or identity documents for sensitive stages.
- The app is internal/local; do not add public auth or exposure mechanisms.
