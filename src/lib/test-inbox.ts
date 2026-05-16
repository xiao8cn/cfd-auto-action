export type TestInboxMessage = {
  subject: string;
  text: string;
  html: string;
};

export type VerificationEvidence = {
  code?: string;
  links: string[];
};

export function extractVerificationEvidence(message: TestInboxMessage): VerificationEvidence {
  const content = `${message.subject}\n${message.text}\n${message.html}`;
  const code = content.match(/\b\d{6}\b/)?.[0];
  const links = [...new Set(
    Array.from(content.matchAll(/https?:\/\/[^\s"'<>]+/g)).map((match) => stripTrailingPunctuation(match[0])),
  )];

  return code ? { code, links } : { links };
}

function stripTrailingPunctuation(value: string) {
  return value.replace(/[.,;:)]+$/g, "");
}
