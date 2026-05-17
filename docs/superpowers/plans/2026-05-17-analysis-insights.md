# Analysis Insights Implementation Plan

## Objective

Add a dashboard analysis slice that turns existing broker automation results into prioritized broker and flow-stage review signals.

## Tasks

- [x] Add analysis insight unit test.
- [x] Implement `src/lib/analysis-insights.ts`.
- [x] Add Dashboard Analysis Insights section.
- [x] Add English and Chinese labels.
- [x] Add compact stage risk chip styling.
- [x] Run full verification.
- [x] Clean generated files and commit.

## Verification

```bash
npm run test -- src/lib/analysis-insights.test.ts
npx tsc --noEmit --pretty false
npm run test
npm run lint
npm run build
npx playwright test
```
