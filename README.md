# Zero-Wait Verification & Refund Pre-Flight Agent

Zero-dependency TypeScript (Node.js 24) prototype addressing operational bottlenecks for **Bloomwell Group GmbH** (AI Automation Engineer / AI Developer application):

- **Zero-Wait Pre-Flight & DSGVO Guard (`preFlightAgent.ts`, `piiMasker.ts`):** Instant identity check (blur/missing fields/duplicate flag), pre-dispatch auto-refunds, Europe/Berlin (`CET`/`CEST`) 14:00 cutoff and weekend DHL Express SLA notice, wrong-payment finance triage, and PII redaction.
- **MedCanG-Ready Hybrid Care Router (`hybridCareRouter.ts`):** Routes by German `PLZ` and `medicalStatus` (`INITIAL_CONSULT`, `FOLLOW_UP`, `PRESCRIPTION_RENEWAL`) to partner doctors or local `Botendienst` pharmacies with HubSpot contact payloads.
- **Predictive Pharmacy Failover (`pharmacyFailover.ts`):** 0-100 reliability scoring, timestamp-based SLA timeout detection, and Slack Block Kit one-click reroute payloads.
- **D-Trust Handoff Monitor (`dTrustHandoffMonitor.ts`):** Tracks whether a signed e-prescription reached the target pharmacy within SLA and flags stuck handoffs.

## Interactive Demo UI

![Demo 1](assets/Demo-1.jpg)

![Demo 2](assets/Demo-2.jpg)

Note: The Google AI Studio app link (`https://ai.studio/apps/753cc574-7ede-410f-9a02-7f3aedbfd393`) currently redirects to Google sign-in in incognito and external sessions, so the embedded screenshots and local tests provide zero-friction verification.

## Run & Test

```bash
npm start
npm test
```

## Scope Note

Prototype uses deterministic rules and mock payloads so external API keys or live D-Trust, HubSpot, or Slack credentials are not required to verify behavior.
