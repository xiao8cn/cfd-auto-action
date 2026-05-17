# Route-Based Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split the portal's anchor-based dashboard sections into real Next.js App Router pages.

**Architecture:** Introduce a shared portal shell and UI helpers, then move each major section from `src/app/page.tsx` into dedicated route pages. Existing store APIs and business logic stay unchanged.

**Tech Stack:** Next.js App Router, React server components, TypeScript, next-intl, Vitest, Playwright.

---

## File Map

- Create `src/components/portal-shell.tsx` for sidebar route navigation.
- Create `src/components/portal-ui.tsx` for `Metric`, `StageDot`, and `statusTone`.
- Modify `src/app/page.tsx` to become the Dashboard overview.
- Create `src/app/source/page.tsx`, `src/app/batches/page.tsx`, `src/app/tasks/page.tsx`, `src/app/reports/page.tsx`, `src/app/analysis/page.tsx`, and `src/app/settings/page.tsx`.
- Modify existing `src/app/brokers/[id]/page.tsx` is not required; create `src/app/brokers/page.tsx` for matrix/list view.
- Modify `tests/e2e/dashboard.spec.ts` to use route pages.

## Tasks

### Task 1: E2E Route Contract

- [ ] Add failing Playwright coverage asserting sidebar links route to `/source`, `/brokers`, `/batches`, `/reports`, `/tasks`, `/business-diffs`, and `/settings`, with no `#` hrefs.
- [ ] Add failing Playwright coverage for primary headings on `/source`, `/brokers`, `/batches`, `/tasks`, `/reports`, and `/settings`.
- [ ] Run the targeted E2E tests and confirm they fail before implementation.

### Task 2: Shared Shell And UI Primitives

- [ ] Create `PortalShell` with route hrefs and active nav styling.
- [ ] Create `Metric`, `StageDot`, and `statusTone` shared exports.
- [ ] Update the Dashboard page to use these shared components.
- [ ] Run lint/type checks for the touched files through `npm run lint`.

### Task 3: Split Route Pages

- [ ] Create `/source`, `/brokers`, `/batches`, `/tasks`, `/reports`, `/analysis`, and `/settings` pages by moving the existing sections.
- [ ] Update Dashboard to keep only overview, report highlights, analysis summary, and profile quality.
- [ ] Update existing E2E flows to open the correct route before interacting with batch, task, report, or settings controls.
- [ ] Run targeted E2E and fix route regressions.

### Task 4: Verification And Commit

- [ ] Run `npm run test`.
- [ ] Run `npm run lint`.
- [ ] Run `npm run build`.
- [ ] Restore `next-env.d.ts` to `import "./.next/types/routes.d.ts";` if build rewrites it.
- [ ] Run `npx playwright test`.
- [ ] Commit the route split.
