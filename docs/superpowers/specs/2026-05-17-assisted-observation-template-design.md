# Assisted Observation Template Design

## Context

Operators can already attach structured assisted observations to human tasks, but the form relies on free-text memory. Real broker assisted flows need repeatable stage checklists, especially for Plus500 and other priority CFD brokers.

## Decision

- Add broker-specific assisted observation templates.
- First broker-specific template: Plus500 CFD onboarding.
- Templates include stage-level hints for:
  - required field labels
  - document types
  - blocker reasons
  - operator guidance
- Templates are guidance only; they do not store real field values or identity data.
- Human Task Queue and Run Detail pass the relevant template into the observation form.
- Operators can apply a stage template to prefill schema hints and then adjust them before saving.
- Add API access for external/internal tools:
  - `GET /api/brokers/:id/assisted-observation-template?reason=kyc`

## Safety Boundary

Templates explicitly instruct operators not to enter or store field values. KYC and POA observations remain redacted by the existing assisted observation normalization.

## Follow-Up

- Add broker-specific templates for other CFD targets after reviewing real preflight artifacts.
- Add template versioning if analysts need to compare guidance changes over time.
