# Schedule Cron Settings Design

## Context

The scheduler already reads `automation_settings.scheduleCron` and supports UTC daily or weekly cron expressions. The Settings panel only displayed the expression, so operators could enable scheduling but could not change the schedule from the portal.

## Decision

- Make `scheduleCron` editable in the Settings panel.
- Include `scheduleCron` in the existing audited `/api/settings` PATCH payload.
- Keep existing scheduler behavior: unsupported expressions are skipped by scheduler decision logic rather than silently interpreted.
- Trim saved schedule expressions through the existing automation settings patch normalization.

## Safety Boundary

Changing the schedule expression only affects when future scheduled batches are created. It does not change defensive verification handling, browser handoff behavior, or KYC/POA automation boundaries.

## Follow-Up

- Add inline validation for the supported cron subset before save.
- Add explicit timezone configuration if operators need non-UTC wall-clock scheduling.
