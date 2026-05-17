# Priority Broker Assisted Signup Implementation Plan

## Goal

Start the real broker automation rollout by turning signup discovery for Plus500, AvaTrade, and eToro into a safe assisted handoff.

## Steps

- [x] Add failing profile tests for signup handoff policy.
- [x] Add failing live probe helper test for paused signup handoff plan.
- [x] Add `assistedSignupHandoff` profile policy and helper.
- [x] Enable signup handoff for Plus500, AvaTrade, and eToro.
- [x] Integrate signup handoff into live probe materialization.
- [x] Document the safety boundary and behavior.
- [x] Run full verification and commit.
