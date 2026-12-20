// pharmacyFailover.ts
function calculateReliabilityScore(node) {
  if (!node.inStock) return 0;
  const freshnessScore = Math.max(0, 40 - node.lastStockSyncMinutesAgo * 0.5);
  const speedScore = Math.max(0, 40 - node.avgConfirmMinutes * 0.8);
  const coverageScore = Math.min(20, Math.max(0, node.deliveryCoverageScore * 20));
  return Math.round(freshnessScore + speedScore + coverageScore);
}
function isSlaTimedOut(assignedAtIso, nowIso, thresholdMinutes = 30) {
  const elapsedMs = new Date(nowIso).getTime() - new Date(assignedAtIso).getTime();
  const elapsedMinutes = Math.max(0, Math.round(elapsedMs / 6e4));
  return {
    timedOut: elapsedMinutes > thresholdMinutes,
    elapsedMinutes
  };
}
function selectFailoverPharmacy(order, network) {
  const current = network.find((p) => p.id === order.currentPharmacyId);
  const threshold = order.slaThresholdMinutes ?? 30;
  const slaStatus = isSlaTimedOut(order.assignedAtIso, order.nowIso, threshold);
  const stockMissing = !current || !current.inStock;
  if (!stockMissing && !slaStatus.timedOut) {
    return {
      orderId: order.orderId,
      action: "KEEP_CURRENT_PHARMACY",
      reason: `Within SLA (${slaStatus.elapsedMinutes}m/${threshold}m) and in stock`,
      recommendedPharmacy: current,
      reliabilityScore: calculateReliabilityScore(current),
      slackApprovalPayload: null
    };
  }
  const prefix = order.plz.slice(0, 2);
  const candidates = network.filter((p) => p.id !== order.currentPharmacyId && p.inStock && p.servesPlzPrefix === prefix).map((p) => ({ node: p, score: calculateReliabilityScore(p) })).sort((a, b) => b.score - a.score);
  const best = candidates[0] ?? null;
  const triggerReason = stockMissing ? "OUT_OF_STOCK" : `SLA_TIMEOUT (${slaStatus.elapsedMinutes}m > ${threshold}m)`;
  if (!best) {
    return {
      orderId: order.orderId,
      action: "HUMAN_ESCALATION_OUT_OF_STOCK",
      reason: `${triggerReason} \u2014 no in-stock backup found for PLZ ${order.plz}`,
      recommendedPharmacy: null,
      reliabilityScore: 0,
      slackApprovalPayload: null
    };
  }
  return {
    orderId: order.orderId,
    action: "SLACK_ONE_CLICK_REROUTE",
    reason: triggerReason,
    failedPharmacyId: order.currentPharmacyId,
    recommendedPharmacy: best.node,
    reliabilityScore: best.score,
    slackApprovalPayload: {
      channel: "#ops-pharmacy-failover",
      text: `Failover triggered for order ${order.orderId} (${triggerReason}). Recommend ${best.node.name} (Score: ${best.score}/100).`,
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*Predictive Pharmacy Failover*
*Order:* ${order.orderId} | *Reason:* ${triggerReason}
*Recommended:* ${best.node.name} (${best.node.id}) \u2014 Reliability Score: *${best.score}/100*`
          }
        },
        {
          type: "actions",
          elements: [
            {
              type: "button",
              text: { type: "plain_text", text: "Approve Re-route" },
              style: "primary",
              action_id: "approve_pharmacy_reroute",
              value: JSON.stringify({
                orderId: order.orderId,
                fromPharmacyId: order.currentPharmacyId,
                toPharmacyId: best.node.id
              })
            }
          ]
        }
      ]
    }
  };
}
export {
  calculateReliabilityScore,
  isSlaTimedOut,
  selectFailoverPharmacy
};
