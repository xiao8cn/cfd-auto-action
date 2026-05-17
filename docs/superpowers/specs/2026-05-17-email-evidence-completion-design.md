# Email Evidence Completion Design

## Objective

Let an operator finish an open email-verification human task directly from already attached authorized inbox evidence. This removes duplicate note entry while preserving the manual checkpoint and resume audit trail.

## Scope

- Dashboard human task cards show a dedicated completion action when an open email task has one or more inbox evidence items.
- Run detail human task cards expose the same action.
- The action calls the existing human task completion API with a standardized operator note.
- The note records that authorized inbox evidence was attached and that the operator confirmed the email checkpoint.

## Safety

- This does not bypass broker email verification.
- Evidence still must be attached from an authorized test mailbox or by an authorized operator.
- The existing resume checkpoint model remains the only way to continue the run after completion.

## Out Of Scope

- Automatic email link opening.
- CAPTCHA, Cloudflare, MFA, KYC, POA, liveness, or slider solving.
- Persistent browser context resume changes.
