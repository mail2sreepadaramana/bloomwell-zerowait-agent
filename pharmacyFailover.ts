export interface PharmacyNode {
  id: string;
  name: string;
  inStock: boolean;
  lastStockSyncMinutesAgo: number; // freshness of stock feed
  avgConfirmMinutes: number;
  servesPlzPrefix: string;
  deliveryCoverageScore: number; // 0.0 to 1.0
}

export interface FailoverOrderInput {
  orderId: string;
  currentPharmacyId: string;
  plz: string;
  assignedAtIso: string;
  nowIso: string;
  slaThresholdMinutes?: number; // default 30m
}

/**
 * Computes a 0-100 Reliability Score from:
 * - Stock freshness (40 pts)
 * - Avg confirmation speed (40 pts)
 * - Delivery area coverage (20 pts)
 */
export function calculateReliabilityScore(node: PharmacyNode): number {
  if (!node.inStock) return 0;

  const freshnessScore = Math.max(0, 40 - node.lastStockSyncMinutesAgo * 0.5);
  const speedScore = Math.max(0, 40 - node.avgConfirmMinutes * 0.8);
  const coverageScore = Math.min(20, Math.max(0, node.deliveryCoverageScore * 20));

  return Math.round(freshnessScore + speedScore + coverageScore);
}

/**
 * Automatically detects SLA timeout from timestamps.
 */
export function isSlaTimedOut(
  assignedAtIso: string,
  nowIso: string,
  thresholdMinutes = 30
): { timedOut: boolean; elapsedMinutes: number } {
  const elapsedMs = new Date(nowIso).getTime() - new Date(assignedAtIso).getTime();
  const elapsedMinutes = Math.max(0, Math.round(elapsedMs / 60000));
  return {
    timedOut: elapsedMinutes > thresholdMinutes,
    elapsedMinutes,
  };
}

export function selectFailoverPharmacy(
  order: FailoverOrderInput,
  network: PharmacyNode[]
) {
  const current = network.find((p) => p.id === order.currentPharmacyId);
  const threshold = order.slaThresholdMinutes ?? 30;
  const slaStatus = isSlaTimedOut(order.assignedAtIso, order.nowIso, threshold);
  const stockMissing = !current || !current.inStock;

  if (!stockMissing && !slaStatus.timedOut) {
    return {
      orderId: order.orderId,
      action: 'KEEP_CURRENT_PHARMACY',
      reason: `Within SLA (${slaStatus.elapsedMinutes}m/${threshold}m) and in stock`,
      recommendedPharmacy: current,
      reliabilityScore: calculateReliabilityScore(current),
      slackApprovalPayload: null,
    };
  }

  const prefix = order.plz.slice(0, 2);
  const candidates = network
    .filter((p) => p.id !== order.currentPharmacyId && p.inStock && p.servesPlzPrefix === prefix)
    .map((p) => ({ node: p, score: calculateReliabilityScore(p) }))
    .sort((a, b) => b.score - a.score);

  const best = candidates[0] ?? null;
  const triggerReason = stockMissing
    ? 'OUT_OF_STOCK'
    : `SLA_TIMEOUT (${slaStatus.elapsedMinutes}m > ${threshold}m)`;

  if (!best) {
    return {
      orderId: order.orderId,
      action: 'HUMAN_ESCALATION_OUT_OF_STOCK',
      reason: `${triggerReason} — no in-stock backup found for PLZ ${order.plz}`,
      recommendedPharmacy: null,
      reliabilityScore: 0,
      slackApprovalPayload: null,
    };
  }

  return {
    orderId: order.orderId,
    action: 'SLACK_ONE_CLICK_REROUTE',
    reason: triggerReason,
    failedPharmacyId: order.currentPharmacyId,
    recommendedPharmacy: best.node,
    reliabilityScore: best.score,
    slackApprovalPayload: {
      channel: '#ops-pharmacy-failover',
      text: `Failover triggered for order ${order.orderId} (${triggerReason}). Recommend ${best.node.name} (Score: ${best.score}/100).`,
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*Predictive Pharmacy Failover*\n*Order:* ${order.orderId} | *Reason:* ${triggerReason}\n*Recommended:* ${best.node.name} (${best.node.id}) — Reliability Score: *${best.score}/100*`,
          },
        },
        {
          type: 'actions',
          elements: [
            {
              type: 'button',
              text: { type: 'plain_text', text: 'Approve Re-route' },
              style: 'primary',
              action_id: 'approve_pharmacy_reroute',
              value: JSON.stringify({
                orderId: order.orderId,
                fromPharmacyId: order.currentPharmacyId,
                toPharmacyId: best.node.id,
              }),
            },
          ],
        },
      ],
    },
  };
}
