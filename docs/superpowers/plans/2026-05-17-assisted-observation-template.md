# Assisted Observation Template Implementation Plan

## Goal

Standardize human-assisted observation capture with broker-specific templates, starting with Plus500.

## Tasks

- [x] Add assisted observation template domain model.
- [x] Add Plus500-specific stage hints for signup, profile, suitability, KYC, POA, and deposit gate.
- [x] Keep generic fallback templates for unknown brokers.
- [x] Add API route for broker assisted observation templates.
- [x] Display templates in Human Task Queue and Run Detail forms.
- [x] Allow operators to apply stage templates to structured observation fields.
- [x] Add tests for domain and API behavior.
- [x] Run full verification and commit this template slice.

## Verification

- `npm run test -- src/lib/assisted-observation-template.test.ts 'src/app/api/brokers/[id]/assisted-observation-template/route.test.ts'`
- `npm run test`
- `npm run lint`
- `npm run build`
- `npx playwright test`
