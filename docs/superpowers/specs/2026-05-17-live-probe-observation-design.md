# Live Probe Observation Design

## Context

The live broker probe already visits the official broker site, captures screenshot and HTML artifacts, detects defensive checkpoints, and identifies signup entries. For real broker coverage work, analysts also need to understand why a signup entry was selected and whether the broker-specific script profile needs maintenance.

## Decision

- Rank all visible anchor/button candidates against broker-specific and generic onboarding hints.
- Persist a non-sensitive `live-probe-observation.json` artifact for each live official-site probe.
- Include:
  - profile id/version
  - page title and final URL
  - defensive blocker reason when present
  - candidate count
  - selected signup text and URL
  - match source: `profile` or `generic`
  - confidence: `high`, `medium`, `low`, or `blocked`
  - maintenance status: `profile-ok`, `generic-fallback`, `manual-review`, or `defensive-pause`
  - top ranked candidates and analyst recommendations
- Add compact labels to the official-site flow step so existing dashboard quality summaries can surface maintenance needs.

## Safety Boundary

This does not submit account forms, solve defensive verification, or bypass checks. It only observes public official-site navigation and prepares better handoff/maintenance evidence.

## Follow-Up

- Add per-broker assisted continuation scripts for profile, suitability, KYC, POA, and deposit-gate observation.
- Promote stable broker-specific hints only after analyst review of captured observation and HTML artifacts.
