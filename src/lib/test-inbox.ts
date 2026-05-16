import type { HumanTask, TestInboxEvidence } from "@/lib/types";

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

export function createTestInboxEvidence(input: {
  task: HumanTask;
  message: TestInboxMessage;
  operator?: string;
  createdAt?: string;
}): TestInboxEvidence {
  if (input.task.reason !== "email") {
    throw new Error("Test inbox evidence can only be attached to email verification tasks");
  }

  const createdAt = input.createdAt ?? new Date().toISOString();
  const evidence = extractVerificationEvidence(input.message);
  const operator = input.operator ?? "local-operator";
  const redactedTextPreview = redactInboxPreview(`${input.message.subject}\n${input.message.text}\n${input.message.html}`);

  return {
    id: `test-inbox-evidence-${input.task.id}-${createdAt}`,
    humanTaskId: input.task.id,
    runId: input.task.runId,
    brokerId: input.task.brokerId,
    brokerName: input.task.brokerName,
    subject: input.message.subject,
    code: evidence.code,
    links: evidence.links,
    redactedTextPreview,
    operator,
    createdAt,
    auditTrail: [
      `${createdAt}: ${operator} attached authorized test inbox evidence to ${input.task.id}.`,
    ],
  };
}

function stripTrailingPunctuation(value: string) {
  return value.replace(/[.,;:)]+$/g, "");
}

function redactInboxPreview(value: string) {
  return value
    .replace(/\b\d{6}\b/g, "[code-redacted]")
    .replace(/https?:\/\/[^\s"'<>]+/g, "[verification-link-redacted]")
    .slice(0, 500);
}
