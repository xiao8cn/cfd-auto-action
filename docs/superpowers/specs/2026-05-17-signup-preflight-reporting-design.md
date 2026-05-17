# Signup Preflight Reporting Design

## Context

Assisted signup preflight now records whether the discovered signup entry was reached, blocked by a defensive checkpoint, or failed navigation. Analysts need this outcome in operational reports instead of opening individual run details.

## Decision

- Aggregate signup preflight outcomes from `flow_steps.detected_labels`.
- Report counters:
  - total
  - reached
  - blocked
  - navigation failed
  - manual review
  - defensive checkpoint counts
- Include the counters in JSON, Markdown, CSV, and Dashboard report metrics.
- Keep the labels business-facing and avoid exposing selectors or maintenance implementation details.

## Safety Boundary

This only reports observed preflight outcomes. It does not automate or bypass any defensive verification, email, MFA, KYC, POA, or liveness checkpoint.
