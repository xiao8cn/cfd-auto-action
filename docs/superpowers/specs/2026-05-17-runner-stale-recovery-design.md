# Runner Stale Recovery Design

## Context

The synchronous queue runner can be interrupted after a queue item is marked `running`. Without recovery, those items stay blocked until an operator manually requeues them.

## Decision

- Treat a `running` queue item as stale when `updated_at` is older than `RUNNER_WORKER_STALE_MS` (default 15 minutes).
- Each `/api/runner-worker/run-once` execution recovers stale running items before selecting due work.
- Recovery marks the item `failed`, keeps the existing attempt count, records a clear `last_error`, and applies the same retry backoff policy used by normal run failures.
- Exhausted items remain failed with no `next_run_at`, so they require operator governance.
- Worker execution payloads and summaries include recovered stale queue item ids/counts for operational visibility.
- The dashboard recent worker execution row displays the recovered stale count when present.

## Safety Boundary

This is queue state recovery only. It does not resume broker pages, bypass Cloudflare/CAPTCHA/slider/email/MFA/KYC/POA, or infer completion of any human checkpoint.

## Follow-Up

- Add a dedicated stale recovery action if operators need to recover without processing due work.
- Add notification hooks when stale recovery exceeds a threshold.
