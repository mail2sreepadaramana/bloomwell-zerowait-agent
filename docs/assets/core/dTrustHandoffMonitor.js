// dTrustHandoffMonitor.ts
function monitorDTrustHandoff(input) {
  const maxMinutes = input.maxHandoffMinutes ?? 15;
  const signedMs = new Date(input.dTrustSignedAtIso).getTime();
  const checkedMs = new Date(input.checkedAtIso).getTime();
  if (input.pharmacyReceivedAtIso) {
    const receivedMs = new Date(input.pharmacyReceivedAtIso).getTime();
    const latencyMinutes = Math.max(0, Math.round((receivedMs - signedMs) / 6e4));
    return {
      prescriptionId: input.prescriptionId,
      status: "DELIVERED_TO_PHARMACY",
      latencyMinutes,
      withinSla: latencyMinutes <= maxMinutes,
      escalation: null
    };
  }
  const elapsedMinutes = Math.max(0, Math.round((checkedMs - signedMs) / 6e4));
  const stuck = elapsedMinutes > maxMinutes;
  return {
    prescriptionId: input.prescriptionId,
    status: stuck ? "HANDOFF_STUCK_ALERT" : "PENDING_PHARMACY_ACK",
    elapsedMinutes,
    withinSla: !stuck,
    escalation: stuck ? {
      slackChannel: "#ops-dtrust-handoff",
      jiraPriority: "High",
      action: "VERIFY_DTRUST_WEBHOOK_AND_REROUTE"
    } : null
  };
}
export {
  monitorDTrustHandoff
};
