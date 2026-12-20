export interface PatientRoutingInput {
  patientId: string;
  postalCode: string; // German PLZ e.g. "60311"
  medicalStatus: 'INITIAL_CONSULT' | 'FOLLOW_UP' | 'PRESCRIPTION_RENEWAL';
  requiresInPersonUnderMedCanG: boolean;
}

export interface PartnerLocation {
  id: string;
  name: string;
  plzPrefix: string;
  type: 'PARTNER_DOCTOR' | 'BOTENDIENST_PHARMACY';
  nextSlotOrEta: string;
}

const PARTNERS: PartnerLocation[] = [
  { id: 'DOC-FFM-01', name: 'Praxis Frankfurt Mitte', plzPrefix: '60', type: 'PARTNER_DOCTOR', nextSlotOrEta: 'Tomorrow 10:30 CET' },
  { id: 'PHM-FFM-02', name: 'Main-Apotheke Botendienst', plzPrefix: '60', type: 'BOTENDIENST_PHARMACY', nextSlotOrEta: 'Same-day local courier' },
  { id: 'DOC-BER-01', name: 'Praxis Berlin Mitte', plzPrefix: '10', type: 'PARTNER_DOCTOR', nextSlotOrEta: 'Tomorrow 14:00 CET' },
  { id: 'PHM-BER-02', name: 'Spree-Apotheke Botendienst', plzPrefix: '10', type: 'BOTENDIENST_PHARMACY', nextSlotOrEta: 'Next-day pickup/delivery' },
];

export function routeHybridCare(input: PatientRoutingInput) {
  const prefix = input.postalCode.slice(0, 2);
  const targetType = input.requiresInPersonUnderMedCanG ? 'PARTNER_DOCTOR' : 'BOTENDIENST_PHARMACY';
  const match = PARTNERS.find((p) => p.plzPrefix === prefix && p.type === targetType) ?? null;

  return {
    patientId: input.patientId,
    careMode: input.requiresInPersonUnderMedCanG ? 'HYBRID_IN_PERSON_DOCTOR' : 'LOCAL_BOTENDIENST_DELIVERY',
    matchedPartner: match,
    hubspotPayload: {
      object: 'contacts',
      properties: {
        medcang_routing_mode: input.requiresInPersonUnderMedCanG ? 'in_person_required' : 'botendienst_eligible',
        assigned_partner_id: match?.id ?? 'MANUAL_NETWORK_LOOKUP',
        postal_code: input.postalCode,
      },
    },
  };
}
