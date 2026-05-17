# CFD Assisted Handoff Coverage Design

## Context

The CFD target pool is seeded from BestBrokers CFD brokers. Earlier assisted signup handoff covered only the first priority proving set, while the current target pool needs consistent live-probe behavior for every explicit CFD broker profile.

## Decision

- Every broker created through `createCfdProfile` now defaults to `assistedSignupHandoff: true`.
- The generic fallback profile remains `assistedSignupHandoff: false`.
- When live-probe finds a signup entry for any explicit CFD broker profile, it pauses with a same-browser-session operator handoff.
- Broker-specific signup candidate ranking still controls which URL is selected before handoff.

## Safety Boundary

This change does not submit forms, fill KYC/POA, bypass Cloudflare/CAPTCHA/slider/email/MFA/liveness, or automate identity checks. It only broadens the safe pause-and-handoff point across the CFD target pool.

## Follow-Up

- Add broker-specific candidate hints for any CFD target whose profile quality reports `generic-fallback` or `manual-review`.
- Add live-site observations to refine per-broker instructions after authorized assisted sessions.
