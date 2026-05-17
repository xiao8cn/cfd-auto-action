# Button-Only Signup Handoff Design

## Objective

Improve real broker live probes when the signup entry is a button, `#` link, or `javascript:` trigger rather than a normal URL. These are common on broker homepages and SPA entry points.

## Scope

- Treat matched signup candidates without navigable hrefs as valid broker-specific signup entries.
- Use the current page URL as the assisted handoff URL.
- Keep the runner in human-assisted mode; no button click or form submission is automated.
- Mark the probe observation as healthy when the matched candidate came from the broker-specific profile.
- Include operator guidance that the same page should be used for continuation.

## Safety

The runner does not click the button, submit forms, or attempt to bypass defensive checks. It only records that a real signup entry exists and creates an operator handoff for the current browser session.

## Out Of Scope

- Automated SPA event execution.
- Selector-driven clicking.
- Account creation, email verification, MFA, KYC, POA, or liveness automation.
