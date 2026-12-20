// piiMasker.ts
function maskPII(input) {
  const redactedTypes = [];
  let text = input;
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  if (emailRegex.test(text)) {
    text = text.replace(emailRegex, "[REDACTED_EMAIL]");
    redactedTypes.push("EMAIL");
  }
  const ibanRegex = /\bDE\d{2}(?:\s?\d{4}){4}\s?\d{2}\b/gi;
  if (ibanRegex.test(text)) {
    text = text.replace(ibanRegex, "[REDACTED_IBAN]");
    redactedTypes.push("IBAN");
  }
  const idRegex = /\b(?:ID|Ausweis|Pass)[\s:#-]*[A-Z0-9]{6,12}\b/gi;
  if (idRegex.test(text)) {
    text = text.replace(idRegex, "[REDACTED_ID]");
    redactedTypes.push("ID_NUMBER");
  }
  const phoneRegex = /(\+?\d{1,3}[\s-]?)?(\(?\d{2,5}\)?[\s-]?)?\d{3,}[\s-]?\d{3,}/g;
  if (phoneRegex.test(text)) {
    text = text.replace(phoneRegex, "[REDACTED_PHONE]");
    redactedTypes.push("PHONE");
  }
  return {
    maskedText: text,
    redactedTypes
  };
}

// preFlightAgent.ts
var VALID_IDENTITY_STATUSES = /* @__PURE__ */ new Set([
  "VERIFIED",
  "NOT_VERIFIED",
  "PENDING_REVIEW",
  "SERVICE_UNAVAILABLE"
]);
function isAfterCutoffOrWeekend(isoTimestamp) {
  const date = new Date(isoTimestamp);
  const berlinParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(date);
  const weekday = berlinParts.find((p) => p.type === "weekday")?.value ?? "";
  const hour = Number(berlinParts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(berlinParts.find((p) => p.type === "minute")?.value ?? "0");
  if (weekday === "Sat" || weekday === "Sun") {
    return { delayed: true, reason: "Weekend order (Europe/Berlin) \u2014 pharmacy processing resumes Monday" };
  }
  if (hour > 14 || hour === 14 && minute > 0) {
    return { delayed: true, reason: "Order placed after 14:00 Europe/Berlin (CET/CEST) pharmacy cutoff" };
  }
  return { delayed: false };
}
function runPreFlightAgent(ticket) {
  const { maskedText, redactedTypes } = maskPII(ticket.customerMessage);
  const parsedNow = ticket.nowIso !== void 0 ? new Date(ticket.nowIso) : null;
  const now = parsedNow && !Number.isNaN(parsedNow.getTime()) ? parsedNow.toISOString() : (/* @__PURE__ */ new Date()).toISOString();
  if (ticket.type === "IDENTITY_VERIFICATION") {
    const issues = [];
    const score = ticket.documentBlurScore;
    const validBlur = typeof score === "number" && Number.isFinite(score) && score >= 0 && score <= 1;
    if (!validBlur) {
      issues.push("Missing or invalid document blur score (expected finite number between 0 and 1)");
    } else if (score > 0.6) {
      issues.push("ID photo is blurry");
    }
    if (ticket.missingFields && ticket.missingFields.length > 0) {
      issues.push(`Missing fields: ${ticket.missingFields.join(", ")}`);
    }
    const rawStatus = ticket.identityVerificationStatus;
    const status = typeof rawStatus === "string" && VALID_IDENTITY_STATUSES.has(rawStatus) ? rawStatus : "UNKNOWN";
    if (issues.length > 0) {
      const dupNote = ticket.isDuplicateAccount ? " Duplicate profile match also flagged for manual DSGVO review." : "";
      return {
        ticketId: ticket.ticketId,
        route: "INSTANT_USER_FEEDBACK",
        confidence: 0.96,
        summaryForOps: `Blocked before human queue. Quality issues: ${issues.join("; ")}. Verification status: ${status}.${dupNote} Context: "${maskedText}"`,
        redactedPII: redactedTypes,
        userReply: `We could not confirm your document quality checks passed. Please re-upload after resolving: ${issues.join(" and ")}.`,
        processedAt: now
      };
    }
    if (ticket.isDuplicateAccount) {
      return {
        ticketId: ticket.ticketId,
        route: "HUMAN_REVIEW_SLACK_JIRA",
        confidence: 0.88,
        summaryForOps: `Possible duplicate identity detected after document quality checks. Verification status: ${status}. Needs manual DSGVO-compliant merge check. Context: "${maskedText}"`,
        redactedPII: redactedTypes,
        userReply: "Your documents passed quality checks, but your submission is held for manual review due to an existing profile match. Identity verification is not yet complete.",
        slackChannel: "#ops-verification-alerts",
        jiraPriority: "High",
        processedAt: now
      };
    }
    if (status === "VERIFIED") {
      return {
        ticketId: ticket.ticketId,
        route: "INSTANT_USER_FEEDBACK",
        confidence: 0.97,
        summaryForOps: `Document quality checks passed and explicit VERIFIED status recorded (no external provider simulated). Context: "${maskedText}"`,
        redactedPII: redactedTypes,
        userReply: "Your documents passed quality checks and your submitted verification status is recorded as VERIFIED.",
        processedAt: now
      };
    }
    const unavail = status === "SERVICE_UNAVAILABLE" || status === "UNKNOWN";
    return {
      ticketId: ticket.ticketId,
      route: "HUMAN_REVIEW_SLACK_JIRA",
      confidence: unavail ? 0.75 : 0.85,
      summaryForOps: `Document quality checks passed, but identity verification is not VERIFIED (status: ${status}). Routed to human review. Context: "${maskedText}"`,
      redactedPII: redactedTypes,
      userReply: status === "SERVICE_UNAVAILABLE" ? "Your documents passed quality checks, but verification is currently unavailable. Your submission is queued for manual review." : status === "PENDING_REVIEW" ? "Your documents passed quality checks and your verification is pending review." : "Your documents passed quality checks, but identity verification is not complete. A reviewer will follow up.",
      slackChannel: "#ops-verification-alerts",
      jiraPriority: unavail ? "High" : "Medium",
      processedAt: now
    };
  }
  if (ticket.type === "EXPRESS_SLA_CHECK" && ticket.shippingTier === "DHL_EXPRESS" && ticket.orderTimestampIso) {
    const check = isAfterCutoffOrWeekend(ticket.orderTimestampIso);
    if (check.delayed) {
      return {
        ticketId: ticket.ticketId,
        route: "PROACTIVE_SLA_NOTICE",
        confidence: 0.94,
        summaryForOps: `Proactive SLA notice sent (${check.reason}). Context: "${maskedText}"`,
        redactedPII: redactedTypes,
        userReply: `Heads up: ${check.reason}. Your DHL Express shipment will be dispatched on the next business day.`,
        processedAt: now
      };
    }
  }
  if (ticket.type === "WRONG_PAYMENT" || ticket.paymentReferenceMismatch) {
    return {
      ticketId: ticket.ticketId,
      route: "FINANCE_OPS_TRIAGE",
      confidence: 0.91,
      summaryForOps: `Payment reference mismatch detected (\u20AC${ticket.amountEur ?? 0}). Routed to finance queue. Context: "${maskedText}"`,
      redactedPII: redactedTypes,
      userReply: "We flagged a payment reference mismatch and prioritized it with our finance team so your order is not delayed.",
      slackChannel: "#ops-finance-escalations",
      jiraPriority: "High",
      processedAt: now
    };
  }
  if (ticket.type === "REFUND_REQUEST") {
    const amount = ticket.amountEur ?? 0;
    if (ticket.orderDispatched === false && amount > 0 && amount <= 100) {
      return {
        ticketId: ticket.ticketId,
        route: "AUTO_APPROVE_REFUND",
        confidence: 0.95,
        summaryForOps: `Eligible for instant refund (\u20AC${amount}) - pharmacy order not dispatched yet. Context: "${maskedText}"`,
        redactedPII: redactedTypes,
        userReply: `Your cancellation is confirmed before dispatch. A refund of \u20AC${amount.toFixed(2)} has been queued automatically.`,
        processedAt: now
      };
    }
    return {
      ticketId: ticket.ticketId,
      route: "HUMAN_REVIEW_SLACK_JIRA",
      confidence: 0.84,
      summaryForOps: `Manual refund review required (\u20AC${amount}, dispatched: ${ticket.orderDispatched}). Sanitized message: "${maskedText}"`,
      redactedPII: redactedTypes,
      userReply: "Your request has been prioritized with our support team with all necessary details attached for quick resolution.",
      slackChannel: "#ops-refund-escalations",
      jiraPriority: amount > 150 ? "High" : "Medium",
      processedAt: now
    };
  }
  return {
    ticketId: ticket.ticketId,
    route: "HUMAN_REVIEW_SLACK_JIRA",
    confidence: 0.7,
    summaryForOps: `General fallback triage. Sanitized message: "${maskedText}"`,
    redactedPII: redactedTypes,
    userReply: "Your request has been received and routed to our support team.",
    slackChannel: "#ops-general-triage",
    jiraPriority: "Low",
    processedAt: now
  };
}
if (typeof process !== "undefined" && process.argv?.[1] && import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}`) {
  const sampleTickets = [
    {
      ticketId: "BW-101",
      type: "IDENTITY_VERIFICATION",
      customerMessage: "Uploaded my Ausweis T220001293, contact me at max.mueller@example.de or +49 170 1234567.",
      documentBlurScore: 0.82,
      missingFields: ["date_of_birth"]
    },
    {
      ticketId: "BW-102",
      type: "REFUND_REQUEST",
      customerMessage: "Please cancel my order, not shipped yet. Email: anna@example.de",
      orderDispatched: false,
      amountEur: 79.5
    },
    {
      ticketId: "BW-103",
      type: "REFUND_REQUEST",
      customerMessage: "Order delayed 9 days! Refund to IBAN DE89 3704 0044 0532 0130 00. Phone: +49 151 98765432, ID: Pass C01X00T47.",
      orderDispatched: true,
      amountEur: 210
    }
  ];
  console.log("=== Zero-Wait Verification & Refund Pre-Flight Agent (Demo Output) ===\n");
  console.log(JSON.stringify(sampleTickets.map(runPreFlightAgent), null, 2));
}
export {
  isAfterCutoffOrWeekend,
  runPreFlightAgent
};
