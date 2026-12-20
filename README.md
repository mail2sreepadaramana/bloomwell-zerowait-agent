# Zero-Wait Verification & Refund Pre-Flight Agent

A lightweight, **zero-dependency TypeScript (Node.js 24)** prototype built to solve two high-impact operational bottlenecks in telemedicine and e-pharmacy platforms: **multi-day identity verification delays** and **manual refund/cancellation triage**, with **DSGVO/GDPR-first PII redaction** before any escalation.

## Why This Matters
Public app store reviews for digital health platforms frequently highlight slow identity verification and delayed refund communication. Most support queues clog up because incomplete submissions (blurry IDs, missing fields) and straightforward pre-dispatch cancellations wait in the same queue as complex cases.

Having built and operated **Medsers (medsers.com)**, a healthcare marketplace and reverse-auction e-pharmacy platform, I have dealt directly with pharmacy-partner exceptions, verification backlogs, and order fulfillment workflows. This prototype applies that domain experience directly to a TypeScript-native stack.

## What It Does
1. **DSGVO/GDPR PII Redaction (`piiMasker.ts`):** Masks emails, German IBANs, ID/Ausweis/Passport numbers, and phone numbers *before* context reaches downstream tools (Slack, Jira, or external LLMs). Ordering rules ensure IBANs and IDs are never partially matched as phone numbers.
2. **Pre-Flight Verification Check (`preFlightAgent.ts`):** Catches blurry document uploads (`documentBlurScore > 0.6`) and missing fields instantly, sending actionable feedback to the user before the ticket ever hits a human queue.
3. **Smart Refund Triage:**
   - **Auto-approve:** Pre-dispatch cancellations under €100 queue automatically.
   - **Human review:** High-value, dispatched, or duplicate-account cases route to `#ops-refund-escalations` / `#ops-verification-alerts` with Jira priority levels and sanitized context.

## Quick Start (Zero Dependencies)
Requires **Node.js 24+** (native TypeScript execution, no `npm install` needed):

    node preFlightAgent.ts

## Production Roadmap (Next Steps)
- Connect real webhooks from HubSpot / Slack / Jira APIs.
- Swap deterministic quality checks for a vision/OCR quality gate and configurable policy thresholds.
- Add structured audit logging (preserving redaction metadata for GDPR compliance).
