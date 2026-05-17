# Business Change Log Filters Design

## Objective

Provide a dedicated analysis page for business-facing onboarding changes so analysts can review historical KYC, POA, signup, deposit gate, and source-derived profile changes outside the dense dashboard.

## Scope

- Add `/business-diffs` as a standalone Business Change Log view.
- Support GET filters for severity, decision, stage, and category.
- Show filtered count versus total count.
- Preserve decision actions through the existing business diff PATCH API.
- Link each change to the broker business profile and current run detail.

## Data Model

The page reads existing `business_diffs`; it does not introduce a new table or mutate comparison semantics.

## Safety

The page displays structured business snapshots already persisted by the runner. It does not add automation, credential handling, or any bypass path for defensive checks.
