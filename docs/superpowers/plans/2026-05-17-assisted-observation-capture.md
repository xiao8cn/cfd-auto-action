# Assisted Observation Capture Implementation Plan

## Goal

Let operators record structured, non-value assisted-flow observations from real broker browser sessions.

## Steps

- [x] Add failing domain test for assisted observation normalization.
- [x] Add failing API route test for human task observation capture.
- [x] Add `AssistedObservation` type and `assisted_observations` table.
- [x] Add store persistence that also materializes a flow step and business snapshot.
- [x] Attach observations to human task detail data.
- [x] Add Run Detail display and capture form.
- [x] Update localized labels.
- [x] Run full verification and commit.
