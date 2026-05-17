# Route-Based Pages Design

## Objective

Replace the dashboard's anchor-based section navigation with real Next.js App Router pages. Each major operational surface should have its own URL and page component.

## Routes

- `/` remains the Dashboard overview with top-level health, report highlights, analysis summary, and profile quality.
- `/source` shows BestBrokers CFD source monitor and target audit actions.
- `/brokers` shows the broker matrix and profile match quality table.
- `/batches` shows batch creation, queue items, worker health, and worker executions.
- `/tasks` shows human tasks, browser handoff sessions, inbox evidence, and resume checkpoints.
- `/reports` shows the operational report and export links.
- `/analysis` shows prioritized broker and stage risk analysis.
- `/settings` shows runtime settings, scheduler executions, security audit summary, and safety note.
- Existing detail/log routes remain: `/business-diffs`, `/security-audit`, `/runs/[id]`, `/brokers/[id]`.

## Architecture

- Add a shared `PortalShell` server component for brand/sidebar navigation and active route state.
- Add shared `Metric`, `StageDot`, and `statusTone` helpers so split pages do not duplicate UI primitives.
- Keep data loading inside route pages using existing store APIs; no new persistence or API changes.
- Move only presentation boundaries. Business logic, store behavior, runner behavior, and artifact policy remain unchanged.

## Testing

- Add E2E coverage that sidebar navigation uses route links instead of `#` anchors.
- Add E2E coverage that `/source`, `/brokers`, `/batches`, `/tasks`, `/reports`, and `/settings` render their primary headings.
- Update existing E2E flows so batch/settings/task actions open the page where those controls now live.

## Out Of Scope

- Auth or permissions changes.
- Store/API changes.
- Visual redesign beyond preserving the current dense dashboard style.
