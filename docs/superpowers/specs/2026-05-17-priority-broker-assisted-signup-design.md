# Priority Broker Assisted Signup Design

## Scope

This slice deepens real broker coverage without submitting account data or bypassing defensive checks. It targets the first priority brokers:

- Plus500
- AvaTrade
- eToro

## Behavior

For these broker profiles, the live probe still performs only safe discovery:

1. Open the official broker site.
2. Detect defensive checkpoints and pause if they appear.
3. Locate the signup/onboarding entry.
4. When the signup entry is found, create a paused `signup` step.
5. Create a human task instructing the operator to continue in the same browser session.
6. Persist browser session files so the operator can continue from the discovered entry.

The runner does not create an account, fill personal information, submit forms, solve CAPTCHA, bypass Cloudflare, complete email/MFA, or upload KYC/POA materials automatically.

## Implementation Notes

- Broker profiles expose `assistedSignupHandoff`.
- `shouldHandoffAtSignup(profile)` keeps profile policy isolated from Playwright code.
- `buildSignupHandoffPlan(...)` creates the normalized paused signup step and operator instructions.
- Non-priority broker profiles keep the previous behavior: signup entry discovery completes the official-site probe.

## Verification

- Broker profile tests assert Plus500, AvaTrade, and eToro enable signup handoff.
- Live probe helper tests assert the paused signup step and same-session instructions are generated.
- Full verification remains `npm run test`, `npm run lint`, `npm run build`, and `npx playwright test`.
