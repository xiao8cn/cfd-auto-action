# Assisted Observation Capture Design

## Scope

This slice makes real assisted broker sessions useful for analysis before full automation exists. When an operator takes over a paused browser session, they can record structured stage observations from the real broker flow.

## Behavior

Operators can attach an assisted observation to any open human task:

- stage: signup, email verification, profile, suitability, KYC, POA, or deposit gate
- current broker URL
- required fields and optional fields as labels only
- requested documents as labels only
- country restrictions, account type options, suitability questions, deposit gate state
- manual blocker reason and operator notes

The observation does not store entered field values, identity numbers, document contents, or uploaded file material.

## Persistence

`assisted_observations` stores the operator observation. The store also materializes:

- a `flow_steps` row with `assisted-observation` labels.
- a `step_business_snapshots` row so run detail and broker profile analysis can use the structured data.
- human task and browser session audit entries.

KYC and POA observations are marked redacted/sensitive at the observation and snapshot layers.

## UI/API

- `POST /api/human-tasks/:id/assisted-observation`
- Run Detail human tasks show existing assisted observations.
- Open human tasks include a compact observation capture form.

## Verification

- Unit test for observation normalization and no-value storage.
- API route test for structured capture.
- Store schema test covers the new observation table query.
- Full verification remains `npm run test`, `npm run lint`, `npm run build`, and `npx playwright test`.
