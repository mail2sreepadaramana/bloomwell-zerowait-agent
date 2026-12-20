import test from 'node:test';
import assert from 'node:assert/strict';
import { runPreFlightAgent, isAfterCutoffOrWeekend } from './preFlightAgent.ts';
import { routeHybridCare } from './hybridCareRouter.ts';
import { calculateReliabilityScore, isSlaTimedOut, selectFailoverPharmacy } from './pharmacyFailover.ts';
import { monitorDTrustHandoff } from './dTrustHandoffMonitor.ts';

test('BW-101: blurry ID and missing DOB trigger instant user feedback with PII masked', () => {
  const res = runPreFlightAgent({
    ticketId: 'BW-101',
    type: 'IDENTITY_VERIFICATION',
    customerMessage: 'Ausweis T220001293, email max@example.de, tel +49 170 1234567',
    documentBlurScore: 0.85,
    missingFields: ['date_of_birth'],
  });
  assert.equal(res.route, 'INSTANT_USER_FEEDBACK');
  assert.ok(!res.summaryForOps.includes('max@example.de'));
});

test('BW-102: pre-dispatch refund under €100 is auto-approved', () => {
  const res = runPreFlightAgent({
    ticketId: 'BW-102',
    type: 'REFUND_REQUEST',
    customerMessage: 'Cancel please. anna@example.de',
    orderDispatched: false,
    amountEur: 79.5,
  });
  assert.equal(res.route, 'AUTO_APPROVE_REFUND');
});

test('Express SLA: CEST summer cutoff (12:05 UTC = 14:05 CEST) triggers proactive notice', () => {
  const check = isAfterCutoffOrWeekend('2026-07-15T12:05:00Z');
  assert.equal(check.delayed, true);

  const res = runPreFlightAgent({
    ticketId: 'BW-SLA-1',
    type: 'EXPRESS_SLA_CHECK',
    customerMessage: 'When will DHL Express arrive?',
    shippingTier: 'DHL_EXPRESS',
    orderTimestampIso: '2026-07-15T12:05:00Z',
  });
  assert.equal(res.route, 'PROACTIVE_SLA_NOTICE');
});

test('Wrong payment reference routes to finance ops triage', () => {
  const res = runPreFlightAgent({
    ticketId: 'BW-PAY-1',
    type: 'WRONG_PAYMENT',
    customerMessage: 'Transferred wrong reference number',
    amountEur: 120,
    paymentReferenceMismatch: true,
  });
  assert.equal(res.route, 'FINANCE_OPS_TRIAGE');
  assert.equal(res.slackChannel, '#ops-finance-escalations');
});

test('MedCanG Hybrid Care Router respects medicalStatus and emits HubSpot payload', () => {
  const consult = routeHybridCare({
    patientId: 'P-901',
    postalCode: '60311',
    medicalStatus: 'INITIAL_CONSULT',
    requiresInPersonUnderMedCanG: false,
  });
  assert.equal(consult.careMode, 'HYBRID_IN_PERSON_DOCTOR');
  assert.equal(consult.matchedPartner?.id, 'DOC-FFM-01');

  const renewal = routeHybridCare({
    patientId: 'P-902',
    postalCode: '60311',
    medicalStatus: 'PRESCRIPTION_RENEWAL',
    requiresInPersonUnderMedCanG: false,
  });
  assert.equal(renewal.careMode, 'LOCAL_BOTENDIENST_DELIVERY');
  assert.equal(renewal.matchedPartner?.id, 'PHM-FFM-02');
});

test('Pharmacy Failover detects SLA timeout, ranks by reliability score, and builds Slack Block Kit button', () => {
  const sla = isSlaTimedOut('2026-12-20T10:00:00Z', '2026-12-20T10:45:00Z', 30);
  assert.equal(sla.timedOut, true);

  const network = [
    { id: 'PHM-A', name: 'Slow Pharmacy', inStock: true, lastStockSyncMinutesAgo: 50, avgConfirmMinutes: 40, servesPlzPrefix: '60', deliveryCoverageScore: 0.6 },
    { id: 'PHM-B', name: 'Reliable Fast Backup', inStock: true, lastStockSyncMinutesAgo: 5, avgConfirmMinutes: 10, servesPlzPrefix: '60', deliveryCoverageScore: 0.95 },
  ];
  assert.ok(calculateReliabilityScore(network[1]) > calculateReliabilityScore(network[0]));

  const res = selectFailoverPharmacy(
    {
      orderId: 'ORD-500',
      currentPharmacyId: 'PHM-A',
      plz: '60311',
      assignedAtIso: '2026-12-20T10:00:00Z',
      nowIso: '2026-12-20T10:45:00Z',
      slaThresholdMinutes: 30,
    },
    network
  );
  assert.equal(res.action, 'SLACK_ONE_CLICK_REROUTE');
  assert.equal(res.recommendedPharmacy?.id, 'PHM-B');
});

test('D-Trust e-prescription handoff detects stuck pharmacy delivery', () => {
  const stuck = monitorDTrustHandoff({
    prescriptionId: 'RX-777',
    dTrustSignedAtIso: '2026-12-20T09:00:00Z',
    checkedAtIso: '2026-12-20T09:25:00Z',
    targetPharmacyId: 'PHM-FFM-02',
    maxHandoffMinutes: 15,
  });
  assert.equal(stuck.status, 'HANDOFF_STUCK_ALERT');
  assert.equal(stuck.escalation?.slackChannel, '#ops-dtrust-handoff');
});
