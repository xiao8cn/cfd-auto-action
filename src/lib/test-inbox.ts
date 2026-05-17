import type { HumanTask, TestInboxEvidence } from "@/lib/types";

export type TestInboxMessage = {
  subject: string;
  text: string;
  html: string;
  receivedAt?: string;
  from?: string;
};

export type VerificationEvidence = {
  code?: string;
  links: string[];
};

type EmailTaskImportPlanItemBase = {
  humanTaskId: string;
  brokerId: string;
  brokerName: string;
};

export type EmailTaskImportPlanItem =
  | (EmailTaskImportPlanItemBase & {
      status: "matched";
      message: TestInboxMessage;
    })
  | (EmailTaskImportPlanItemBase & {
      status: "already-has-evidence" | "not-open-email-task" | "no-match";
    });

export function extractVerificationEvidence(message: TestInboxMessage): VerificationEvidence {
  const content = `${message.subject}\n${message.text}\n${message.html}`;
  const code = content.match(/\b\d{6}\b/)?.[0];
  const links = [...new Set(
    Array.from(content.matchAll(/https?:\/\/[^\s"'<>]+/g)).map((match) => stripTrailingPunctuation(match[0])),
  )];

  return code ? { code, links } : { links };
}

export function parseTestInboxJsonl(content: string): TestInboxMessage[] {
  return content
    .split(/\r?\n/g)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Partial<TestInboxMessage>)
    .map((message) => ({
      subject: String(message.subject ?? ""),
      text: String(message.text ?? ""),
      html: String(message.html ?? ""),
      receivedAt: message.receivedAt ? String(message.receivedAt) : undefined,
      from: message.from ? String(message.from) : undefined,
    }))
    .filter((message) => message.subject || message.text || message.html);
}

export function selectMessageForEmailTask(
  task: HumanTask,
  messages: TestInboxMessage[],
): TestInboxMessage | undefined {
  if (task.reason !== "email") {
    return undefined;
  }

  const brokerTokens = [
    task.brokerId,
    task.brokerName,
    ...task.brokerName.split(/\s+/g),
  ].map((token) => token.toLowerCase()).filter(Boolean);

  return messages
    .filter((message) => {
      const content = `${message.subject}\n${message.text}\n${message.html}`.toLowerCase();
      const evidence = extractVerificationEvidence(message);
      return (evidence.code || evidence.links.length > 0) && brokerTokens.some((token) => content.includes(token));
    })
    .sort((left, right) => (right.receivedAt ?? "").localeCompare(left.receivedAt ?? ""))[0];
}

export function createOpenEmailTaskImportPlan(
  tasks: Array<HumanTask & { inboxEvidence?: TestInboxEvidence[] }>,
  messages: TestInboxMessage[],
): EmailTaskImportPlanItem[] {
  return tasks.map((task) => {
    const base = {
      humanTaskId: task.id,
      brokerId: task.brokerId,
      brokerName: task.brokerName,
    };

    if (task.reason !== "email" || task.status !== "open") {
      return {
        ...base,
        status: "not-open-email-task",
      };
    }

    if ((task.inboxEvidence ?? []).length > 0) {
      return {
        ...base,
        status: "already-has-evidence",
      };
    }

    const message = selectMessageForEmailTask(task, messages);
    if (!message) {
      return {
        ...base,
        status: "no-match",
      };
    }

    return {
      ...base,
      status: "matched",
      message,
    };
  });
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
