# Same-Page Handoff Reporting Design

## Objective

Make button-driven signup entries visible in business-facing reports. Broker sites often expose signup through a same-page button or SPA handler, so analysts need to see that the run paused at a valid entry point even when no distinct signup URL exists.

## Scope

- Propagate `signup-entry:same-page-handoff` from live probe detection into the signup handoff step.
- Add a `samePageHandoff` counter to signup preflight reporting.
- Render the counter in JSON, CSV, Markdown, and the dashboard report metrics.
- Add a report highlight when same-page handoffs require operator confirmation.

## Safety

This only improves reporting. The runner still does not click SPA buttons, submit forms, or bypass Cloudflare, CAPTCHA, slider, email, MFA, KYC, POA, or liveness checks.

## Out Of Scope

- Selector-driven signup button clicking.
- Browser session replay.
- Broker-specific UI automation beyond the existing assisted handoff checkpoint.
