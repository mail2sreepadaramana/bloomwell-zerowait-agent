import { maskPII } from './piiMasker.ts';

type RequestType = 'IDENTITY_VERIFICATION' | 'REFUND_REQUEST';
type ActionRoute = 'INSTANT_USER_FEEDBACK' | 'AUTO_APPROVE_REFUND' | 'HUMAN_REVIEW_SLACK_JIRA';

interface IncomingTicket {
  ticketId: string;
  type: RequestType;
  customerMessage: string;
  documentBlurScore?: number; // 0.0 (sharp) to 1.0 (very blurry)
  missingFields?: string[];
  orderDispatched?: boolean;
  amountEur?: number;
  isDuplicateAccount?: boolean;
}

interface AgentDecision {
  ticketId: string;
  route: ActionRoute;
  confidence: number;
  summaryForOps: string;
  redactedPII: string[];
  userReply: string;
  slackChannel?: string;
  jiraPriority?: 'Low' | 'Medium' | 'High';
  processedAt: string;
}

function runPreFlightAgent(ticket: IncomingTicket): AgentDecision {
  const { maskedText, redactedTypes } = maskPII(ticket.customerMessage);
  const now = new Date().toISOString();

  // Case 1: Identity verification pre-flight check (fixes 7-day verification delay)
  if (ticket.type === 'IDENTITY_VERIFICATION') {
    const issues: string[] = [];
    if ((ticket.documentBlurScore ?? 0) > 0.6) {
      issues.push('ID photo is blurry');
    }
    if (ticket.missingFields && ticket.missingFields.length > 0) {
      issues.push(`Missing fields: ${ticket.missingFields.join(', ')}`);
    }

    if (issues.length > 0) {
      return {
        ticketId: ticket.ticketId,
        route: 'INSTANT_USER_FEEDBACK',
        confidence: 0.96,
        summaryForOps: `Blocked before human queue. Issues: ${issues.join('; ')}. Context: "${maskedText}"`,
        redactedPII: redactedTypes,
        userReply: `We checked your submission instantly. Please re-upload after fixing: ${issues.join(' and ')}. This avoids a multi-day review wait.`,
        processedAt: now,
      };
    }

    if (ticket.isDuplicateAccount) {
      return {
        ticketId: ticket.ticketId,
        route: 'HUMAN_REVIEW_SLACK_JIRA',
        confidence: 0.88,
        summaryForOps: `Possible duplicate identity detected. Needs manual DSGVO-compliant merge check. Context: "${maskedText}"`,
        redactedPII: redactedTypes,
        userReply: 'Your documents passed quality checks and are routed for a quick final check due to an existing profile match.',
        slackChannel: '#ops-verification-alerts',
        jiraPriority: 'High',
        processedAt: now,
      };
    }
  }

  // Case 2: Refund / cancellation triage
  if (ticket.type === 'REFUND_REQUEST') {
    const amount = ticket.amountEur ?? 0;

    // Simple safe refund: not dispatched & under €100
    if (ticket.orderDispatched === false && amount > 0 && amount <= 100) {
      return {
        ticketId: ticket.ticketId,
        route: 'AUTO_APPROVE_REFUND',
        confidence: 0.95,
        summaryForOps: `Eligible for instant refund (€${amount}) - pharmacy order not dispatched yet. Context: "${maskedText}"`,
        redactedPII: redactedTypes,
        userReply: `Your cancellation is confirmed before dispatch. A refund of €${amount.toFixed(2)} has been queued automatically.`,
        processedAt: now,
      };
    }

    // Complex / high-value / already dispatched -> human review with masked PII
    return {
      ticketId: ticket.ticketId,
      route: 'HUMAN_REVIEW_SLACK_JIRA',
      confidence: 0.84,
      summaryForOps: `Manual refund review required (€${amount}, dispatched: ${ticket.orderDispatched}). Sanitized message: "${maskedText}"`,
      redactedPII: redactedTypes,
      userReply: 'Your request has been prioritized with our support team with all necessary details attached for quick resolution.',
      slackChannel: '#ops-refund-escalations',
      jiraPriority: amount > 150 ? 'High' : 'Medium',
      processedAt: now,
    };
  }

  return {
    ticketId: ticket.ticketId,
    route: 'HUMAN_REVIEW_SLACK_JIRA',
    confidence: 0.7,
    summaryForOps: `General fallback triage. Sanitized message: "${maskedText}"`,
    redactedPII: redactedTypes,
    userReply: 'Your request has been received and routed to our support team.',
    slackChannel: '#ops-general-triage',
    jiraPriority: 'Low',
    processedAt: now,
  };
}

// --- Demo Scenarios inspired by Bloomwell operational bottlenecks ---
const sampleTickets: IncomingTicket[] = [
  {
    ticketId: 'BW-101',
    type: 'IDENTITY_VERIFICATION',
    customerMessage: 'Uploaded my Ausweis T220001293, contact me at max.mueller@example.de or +49 170 1234567.',
    documentBlurScore: 0.82,
    missingFields: ['date_of_birth'],
  },
  {
    ticketId: 'BW-102',
    type: 'REFUND_REQUEST',
    customerMessage: 'Please cancel my order, not shipped yet. Email: anna@example.de',
    orderDispatched: false,
    amountEur: 79.5,
  },
  {
    ticketId: 'BW-103',
    type: 'REFUND_REQUEST',
    customerMessage: 'Order delayed 9 days! Refund to IBAN DE89 3704 0044 0532 0130 00. Phone: +49 151 98765432, ID: Pass C01X00T47.',
    orderDispatched: true,
    amountEur: 210,
  },
];

console.log('=== Zero-Wait Verification & Refund Pre-Flight Agent (Demo Output) ===\n');
const results = sampleTickets.map(runPreFlightAgent);
console.log(JSON.stringify(results, null, 2));
