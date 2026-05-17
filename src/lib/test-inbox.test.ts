import { describe, expect, it } from "vitest";
import {
  createOpenEmailTaskImportPlan,
  createTestInboxEvidence,
  extractVerificationEvidence,
  parseTestInboxJsonl,
  selectMessageForEmailTask,
} from "@/lib/test-inbox";
import type { HumanTask } from "@/lib/types";

describe("test inbox parser", () => {
  it("extracts verification link and code from authorized test email", () => {
    const evidence = extractVerificationEvidence({
      subject: "Verify your Plus500 account",
      text: "Your verification code is 123456. Click https://example.test/verify?token=abc to continue.",
      html: "",
    });

    expect(evidence).toEqual({
      code: "123456",
      links: ["https://example.test/verify?token=abc"],
    });
  });

  it("extracts links from simple html email bodies", () => {
    const evidence = extractVerificationEvidence({
      subject: "Confirm your address",
      text: "",
      html: '<a href="https://broker.test/email/confirm?token=xyz">Confirm email</a>',
    });

    expect(evidence).toEqual({
      links: ["https://broker.test/email/confirm?token=xyz"],
    });
  });

  it("returns empty evidence when no verification content exists", () => {
    expect(extractVerificationEvidence({ subject: "Welcome", text: "No code here.", html: "" })).toEqual({
      links: [],
    });
  });

  it("creates redacted inbox evidence for an email checkpoint task", () => {
    const evidence = createTestInboxEvidence({
      task: task("email"),
      message: {
        subject: "Verify your Plus500 account",
        text: "Code 123456. Continue at https://broker.test/verify?token=secret",
        html: "",
      },
      operator: "analyst-1",
      createdAt: "2026-05-16T10:00:00.000Z",
    });

    expect(evidence).toMatchObject({
      humanTaskId: "task-1",
      runId: "run-1",
      brokerId: "plus500",
      code: "123456",
      links: ["https://broker.test/verify?token=secret"],
      operator: "analyst-1",
    });
    expect(evidence.redactedTextPreview).toContain("[code-redacted]");
    expect(evidence.redactedTextPreview).toContain("[verification-link-redacted]");
    expect(evidence.redactedTextPreview).not.toContain("123456");
    expect(evidence.redactedTextPreview).not.toContain("token=secret");
  });

  it("rejects inbox evidence for non-email checkpoint tasks", () => {
    expect(() =>
      createTestInboxEvidence({
        task: task("captcha"),
        message: {
          subject: "Verify",
          text: "Code 123456",
          html: "",
        },
      }),
    ).toThrow("Test inbox evidence can only be attached to email verification tasks");
  });

  it("parses authorized JSONL mailbox exports and selects the newest matching broker verification message", () => {
    const messages = parseTestInboxJsonl([
      JSON.stringify({
        subject: "General market update",
        text: "No verification here.",
        html: "",
        receivedAt: "2026-05-17T08:00:00.000Z",
      }),
      JSON.stringify({
        subject: "Verify your Plus500 account",
        text: "Code 123456. Continue at https://plus500.test/verify?token=old",
        html: "",
        receivedAt: "2026-05-17T09:00:00.000Z",
      }),
      JSON.stringify({
        subject: "Plus500 email verification",
        text: "Use code 654321 or open https://plus500.test/verify?token=new",
        html: "",
        receivedAt: "2026-05-17T10:00:00.000Z",
      }),
    ].join("\n"));

    expect(selectMessageForEmailTask(task("email"), messages)).toMatchObject({
      subject: "Plus500 email verification",
      text: expect.stringContaining("654321"),
    });
  });

  it("plans batch imports only for open email tasks without existing evidence", () => {
    const plan = createOpenEmailTaskImportPlan([
      {
        ...task("email"),
        id: "task-email",
        inboxEvidence: [],
      },
      {
        ...task("email"),
        id: "task-existing",
        brokerId: "avatrade",
        brokerName: "AvaTrade",
        inboxEvidence: [{
          id: "evidence-existing",
          humanTaskId: "task-existing",
          runId: "run-1",
          brokerId: "avatrade",
          brokerName: "AvaTrade",
          subject: "AvaTrade verification",
          links: ["https://avatrade.test/verify"],
          redactedTextPreview: "[verification-link-redacted]",
          operator: "local-operator",
          createdAt: "2026-05-16T10:05:00.000Z",
          auditTrail: [],
        }],
      },
      {
        ...task("captcha"),
        id: "task-captcha",
        inboxEvidence: [],
      },
    ], [{
      subject: "Plus500 verification",
      text: "Use 123456 or https://plus500.test/verify",
      html: "",
      receivedAt: "2026-05-16T10:10:00.000Z",
    }]);

    expect(plan.map((item) => [item.humanTaskId, item.status])).toEqual([
      ["task-email", "matched"],
      ["task-existing", "already-has-evidence"],
      ["task-captcha", "not-open-email-task"],
    ]);
  });
});

function task(reason: HumanTask["reason"]): HumanTask {
  return {
    id: "task-1",
    runId: "run-1",
    brokerId: "plus500",
    brokerName: "Plus500",
    reason,
    browserSessionRef: "session-1",
    instructions: "Complete email verification.",
    status: "open",
    createdAt: "2026-05-16T09:00:00.000Z",
    auditTrail: [],
  };
}
