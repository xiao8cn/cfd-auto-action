# Assisted Signup Preflight Design

## Context

Priority broker profiles such as Plus500 can already identify a signup entry and create a human handoff. That handoff previously paused before visiting the signup URL, which left analysts without evidence of what actually appears at the entry page.

## Decision

- For profiles with `assistedSignupHandoff`, the live probe now performs a read-only signup preflight after discovering the signup URL.
- The preflight navigates to the signup URL, waits for the page to settle, classifies the page, and stops.
- It never fills, clicks through, submits forms, solves challenges, or uploads identity/POA materials.
- The signup step records:
  - `signup-preflight:reached`
  - `signup-preflight:blocked`
  - `signup-preflight:navigation-failed`
  - defensive checkpoint labels when detected
- The human task reason becomes the detected checkpoint reason when the preflight lands on slider/email/MFA/KYC/POA/etc.; otherwise it stays `manual-review`.
- The browser session handoff URL is the final preflight URL, so operators continue from the exact page the runner inspected.
- The runner captures signup preflight screenshot and HTML artifacts for historical comparison and analyst review.

## Safety Boundary

This is observation-only. Defensive verification and KYC/POA gates remain human checkpoints. No bypass or automated submission logic is introduced.

## Follow-Up

- Add broker-specific post-signup assisted observations for authorized test accounts.
- Add preflight outcome counters to the dashboard once enough real runs exist.
- Add per-broker preflight timeout overrides if specific sites require slower loading.
