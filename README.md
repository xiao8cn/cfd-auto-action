# Otacation

Local/internal portal for BestBrokers-driven broker onboarding research.

BestBrokers is treated as a ranking and broker-information source. The automation target pool is the current Top 20 broker websites derived from BestBrokers data.

## Run locally

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:3100`.

## Safety boundary

The runner does not bypass Cloudflare, CAPTCHA, sliders, MFA, email verification, liveness checks, KYC, or POA gates. Those events create human tasks and audit entries.

Sensitive KYC/POA pages do not produce raw screenshots. The system records status, detected fields, notes, and skipped/redacted artifact metadata instead.
# cfd-auto-action
