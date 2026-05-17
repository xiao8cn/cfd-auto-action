# Scheduler Productionization Design

## Summary

The previous scheduler endpoint created a scheduled batch every time it was called. This phase makes it safe for a real local/内网 cron caller by adding due-slot calculation, duplicate prevention, manual force mode, and scheduler execution audit records.

## Scope

- Support a conservative UTC cron subset:
  - daily: `minute hour * * *`
  - weekly: `minute hour * * dayOfWeek`
- Treat UI "Create scheduled batch" as operator-forced verification.
- Treat external `POST /api/schedules/run-due` without `force` as a due-only scheduler call.
- Persist every scheduler decision in `scheduler_executions`.
- Keep the worker separate: scheduled creation only creates a batch and queue items; `runner-worker` still processes queue items.

## Behavior

- Disabled schedule: skip with `skipped-disabled`.
- No enabled broker targets: skip with `skipped-no-targets`.
- Unsupported cron expression: skip with `skipped-unsupported-cron`.
- Current due slot already has a scheduled batch: skip with `skipped-not-due`.
- New due slot: create a `scheduled` run batch.
- Manual force: create immediately while still logging due/next due metadata.

## API

- `GET /api/schedules/run-due`: return recent scheduler execution audit rows.
- `POST /api/schedules/run-due`: run scheduler decision.
  - Body `{ "force": true, "operator": "local-operator" }` creates an operator-forced scheduled batch.
  - Empty body is intended for cron and only creates when due.

## Notes

The first version uses UTC cron interpretation because `automation_settings` does not yet store an explicit timezone. A later security/settings phase can add `scheduleTimezone` if operators need wall-clock local scheduling.
