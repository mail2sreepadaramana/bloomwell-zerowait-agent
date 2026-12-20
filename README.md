# Zero-Wait Verification & Refund Pre-Flight Agent

Zero-dependency TypeScript (Node.js 24) prototype addressing operational bottlenecks for **Bloomwell Group GmbH** (AI Automation Engineer / AI Developer application):

- **Zero-Wait Pre-Flight & DSGVO Guard (`preFlightAgent.ts`, `piiMasker.ts`):** Instant identity check (blur/missing fields/duplicate flag), pre-dispatch auto-refunds, Europe/Berlin (`CET`/`CEST`) 14:00 cutoff & weekend DHL Express SLA notice, wrong-payment finance triage, and PII redaction.
- **MedCanG-Ready Hybrid Care Router (`hybridCareRouter.ts`):** Routes by German `PLZ` and `medicalStatus` (`INITIAL_CONSULT`, `FOLLOW_UP`, `PRESCRIPTION_RENEWAL`) to partner doctors or local `Botendienst` pharmacies with HubSpot contact payloads.
- **Predictive Pharmacy Failover (`pharmacyFailover.ts`):** 0-100 reliability scoring, timestamp-based SLA timeout detection, and Slack Block Kit one-click reroute payloads.
- **D-Trust Handoff Monitor (`dTrustHandoffMonitor.ts`):** Tracks whether a signed e-prescription reached the target pharmacy within SLA and flags stuck handoffs.

## Run & Test

```bash
npm start
npm test
```

## Scope Note

Prototype uses deterministic rules and mock payloads so external API keys or live D-Trust/HubSpot/Slack credentials are not required to verify behavior.
