# Settings Security Headers Design

## Objective

Make Settings UI writes carry an explicit security identity instead of relying on server-side local defaults.

## Scope

- Add `x-otacation-operator: local-operator` to Settings PATCH requests.
- Add `x-otacation-role: admin` to Settings PATCH requests.
- Keep the existing `updatedBy` body field for backward compatibility.

## Rationale

Settings changes control sensitive artifact policy, schedule behavior, retention, and default run mode. The audit log should show an intentional UI actor and role even in the current local/internal deployment.

## Out Of Scope

- Full authentication.
- Role selection UI.
- Remote identity provider integration.
