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
  const inPersonRequired =
    input.requiresInPersonUnderMedCanG || input.medicalStatus === 'INITIAL_CONSULT';

  const targetType = inPersonRequired ? 'PARTNER_DOCTOR' : 'BOTENDIENST_PHARMACY';
  const match = PARTNERS.find((p) => p.plzPrefix === prefix && p.type === targetType) ?? null;

  const routingReason = input.requiresInPersonUnderMedCanG
    ? 'MedCanG in-person mandate'
    : input.medicalStatus === 'INITIAL_CONSULT'
      ? 'Initial consult requires clinician intake'
      : input.medicalStatus === 'FOLLOW_UP'
        ? 'Follow-up eligible for hybrid/Botendienst'
        : 'Renewal eligible for local Botendienst';

  return {
    patientId: input.patientId,
    medicalStatus: input.medicalStatus,
    careMode: inPersonRequired ? 'HYBRID_IN_PERSON_DOCTOR' : 'LOCAL_BOTENDIENST_DELIVERY',
    routingReason,
    matchedPartner: match,
    hubspotPayload: {
      object: 'contacts',
      properties: {
        medcang_routing_mode: inPersonRequired ? 'in_person_required' : 'botendienst_eligible',
        medical_status: input.medicalStatus,
        assigned_partner_id: match?.id ?? 'MANUAL_NETWORK_LOOKUP',
        postal_code: input.postalCode,
      },
    },
  };
}
