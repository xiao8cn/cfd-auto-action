# Default Run Mode Settings Design

## Context

Scheduled and source-change batches read `automation_settings.defaultRunMode`, but the Settings panel only displayed that value. Operators could not switch scheduled/default execution between `mock` and `live-probe` from the portal.

## Decision

- Add a Settings panel select for `defaultRunMode`.
- Support `mock` and `live-probe` as operator-facing choices.
- Save `defaultRunMode` through the existing `/api/settings` PATCH contract.
- Keep the existing settings security audit path; default mode changes are part of audited settings writes.
- The batch panel still allows per-batch override, so changing the default does not force all manual batches.

## Safety Boundary

Switching the default to `live-probe` only changes how future scheduled/source-change batches are queued. Live-probe still pauses at signup handoff, defensive verification, email, MFA, liveness, KYC, and POA checkpoints.

## Follow-Up

- Add a confirmation step before enabling scheduled `live-probe` runs.
- Add `scheduleTimezone` if operators need wall-clock local scheduling.
