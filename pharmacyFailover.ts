export interface PharmacyNode {
  id: string;
  name: string;
  inStock: boolean;
  avgConfirmMinutes: number;
  servesPlzPrefix: string;
  slaBreached?: boolean;
}

export function selectFailoverPharmacy(
  failedPharmacyId: string,
  plz: string,
  network: PharmacyNode[]
) {
  const prefix = plz.slice(0, 2);
  const candidates = network
    .filter((p) => p.id !== failedPharmacyId && p.inStock && p.servesPlzPrefix === prefix && !p.slaBreached)
    .sort((a, b) => a.avgConfirmMinutes - b.avgConfirmMinutes);

  const backup = candidates[0] ?? null;

  return {
    action: backup ? 'SLACK_ONE_CLICK_REROUTE' : 'HUMAN_ESCALATION_OUT_OF_STOCK',
    failedPharmacyId,
    recommendedPharmacy: backup,
    slackApprovalPayload: backup
      ? {
          channel: '#ops-pharmacy-failover',
          text: `Failover triggered for ${failedPharmacyId}. One-click reroute to ${backup.name} (ETA confirm: ${backup.avgConfirmMinutes}m).`,
        }
      : null,
  };
}
