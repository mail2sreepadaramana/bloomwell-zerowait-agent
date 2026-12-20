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
export {
  maskPII
};
