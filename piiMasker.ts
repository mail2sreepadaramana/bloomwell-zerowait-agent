export interface MaskResult {
  maskedText: string;
  redactedTypes: string[];
}

export function maskPII(input: string): MaskResult {
  const redactedTypes: string[] = [];
  let text = input;

  // 1. Email
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  if (emailRegex.test(text)) {
    text = text.replace(emailRegex, '[REDACTED_EMAIL]');
    redactedTypes.push('EMAIL');
  }

  // 2. German IBAN (run before phone regex so digits aren't split)
  const ibanRegex = /\bDE\d{2}(?:\s?\d{4}){4}\s?\d{2}\b/gi;
  if (ibanRegex.test(text)) {
    text = text.replace(ibanRegex, '[REDACTED_IBAN]');
    redactedTypes.push('IBAN');
  }

  // 3. German ID / Passport pattern (run before phone regex)
  const idRegex = /\b(?:ID|Ausweis|Pass)[\s:#-]*[A-Z0-9]{6,12}\b/gi;
  if (idRegex.test(text)) {
    text = text.replace(idRegex, '[REDACTED_ID]');
    redactedTypes.push('ID_NUMBER');
  }

  // 4. Phone numbers (German / international)
  const phoneRegex = /(\+?\d{1,3}[\s-]?)?(\(?\d{2,5}\)?[\s-]?)?\d{3,}[\s-]?\d{3,}/g;
  if (phoneRegex.test(text)) {
    text = text.replace(phoneRegex, '[REDACTED_PHONE]');
    redactedTypes.push('PHONE');
  }

  return {
    maskedText: text,
    redactedTypes,
  };
}
