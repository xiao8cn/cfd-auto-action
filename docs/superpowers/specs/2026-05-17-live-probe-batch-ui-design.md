# Live-Probe Batch UI Design

## Context

Manual batch creation was available from the dashboard, but the client always posted `mode: "mock"`. That prevented operators from starting live-probe assisted runs for the CFD target pool from the main workflow surface.

## Decision

- Add a compact batch mode selector to the Batch Runs panel.
- Support `mock` and `live-probe` for manual batch creation.
- Initialize the selector from automation settings when the default mode is `live-probe`; otherwise default to `mock`.
- Continue using the existing `/api/run-batches` contract and queue worker path.

## Safety Boundary

Live-probe batches still stop at signup handoff, defensive verification, email, MFA, KYC, POA, liveness, or other human checkpoints. The UI mode selector does not add form submission or bypass behavior.

## Follow-Up

- Add a per-broker selection UI instead of always using all enabled brokers.
- Add a visible warning/confirmation before launching large live-probe batches.
