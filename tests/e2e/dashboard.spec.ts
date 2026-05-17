import { expect, test, type APIRequestContext } from "@playwright/test";

async function runAssistedMockFlow(request: APIRequestContext) {
  const startResponse = await request.post("/api/runs", {
    data: { brokerId: "fusion-markets" },
  });
  expect(startResponse.ok()).toBeTruthy();
  const startPayload = await startResponse.json();
  const materialized = startPayload.runs[0];
  const runId = materialized.run.id as string;
  const taskId = materialized.humanTasks[0].id as string;

  const completeResponse = await request.post(`/api/human-tasks/${taskId}/complete`, {
    data: {
      operator: "e2e-operator",
      notes: "E2E completed checkpoint for screenshot diff baseline.",
    },
  });
  expect(completeResponse.ok()).toBeTruthy();
  const completePayload = await completeResponse.json();
  const checkpointId = completePayload.resumeCheckpoint.id as string;

  const resumeResponse = await request.post(`/api/resume-checkpoints/${checkpointId}/run`);
  expect(resumeResponse.ok()).toBeTruthy();
  const resumePayload = await resumeResponse.json();
  return {
    runId,
    runDetail: resumePayload.runDetail,
  };
}

test("dashboard exposes BestBrokers source and broker automation matrix", async ({ page, context }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Broker KYC Flow Automation Results Portal" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Profile Match Quality" })).toBeVisible();
  await expect(page.getByText("Generic fallback", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Operational Report" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Analysis Insights" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Report" })).toHaveAttribute("href", "/reports");
  await expect(page.getByRole("main").getByRole("link", { name: "Broker Matrix" })).toHaveAttribute("href", "/brokers");
});

test("source, broker, report, and batch pages expose their primary controls", async ({ page, context }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);

  await page.goto("/source");
  await expect(page.getByRole("columnheader", { name: "CFD licenses/regulators" })).toBeVisible();

  await page.goto("/brokers");
  await expect(page.getByRole("heading", { name: "Broker Matrix" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Deep Flow" })).toBeVisible();
  await expect(page.getByText(/observed from runs/).first()).toBeVisible();
  await expect(page.getByText(/Needs maintenance:\s*\d+/)).toBeVisible();

  await page.goto("/reports");
  await expect(page.getByRole("link", { name: "Open Markdown" })).toHaveAttribute("href", "/api/reports/summary?format=markdown");
  await expect(page.getByRole("link", { name: "Open CSV" })).toHaveAttribute("href", "/api/reports/summary?format=csv");

  await page.goto("/batches");
  await expect(page.getByRole("heading", { name: "Batch Runs" })).toBeVisible();
  await expect(page.getByText("Batch mode", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mock batch" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Live probe batch" })).toBeVisible();
  await expect(page.getByText("Due", { exact: true })).toBeVisible();
  await expect(page.getByText("Stale running", { exact: true })).toBeVisible();
  await expect(page.getByText("Recent worker executions", { exact: true })).toBeVisible();
  await expect(page.getByText("Failed exhausted", { exact: true })).toBeVisible();
});

test("sidebar uses route links instead of dashboard anchors", async ({ page, context }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);
  await page.goto("/");

  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/");
  await expect(nav.getByRole("link", { name: "BestBrokers Monitor" })).toHaveAttribute("href", "/source");
  await expect(nav.getByRole("link", { name: "Broker Matrix" })).toHaveAttribute("href", "/brokers");
  await expect(nav.getByRole("link", { name: "Batch Runs" })).toHaveAttribute("href", "/batches");
  await expect(nav.getByRole("link", { name: "Report" })).toHaveAttribute("href", "/reports");
  await expect(nav.getByRole("link", { name: "Analysis" })).toHaveAttribute("href", "/analysis");
  await expect(nav.getByRole("link", { name: "Human Tasks" })).toHaveAttribute("href", "/tasks");
  await expect(nav.getByRole("link", { name: "Change Log" })).toHaveAttribute("href", "/changes");
  await expect(nav.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");

  const hrefs = await nav.locator("a").evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
  expect(hrefs.filter((href) => href.startsWith("#"))).toEqual([]);
});

test("primary dashboard sections are available as standalone routes", async ({ page, context }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);

  const routeHeadings = [
    ["/source", "BestBrokers Monitor"],
    ["/brokers", "Broker Matrix"],
    ["/batches", "Batch Runs"],
    ["/reports", "Operational Report"],
    ["/analysis", "Analysis Insights"],
    ["/tasks", "Human Task Queue"],
    ["/settings", "Settings"],
  ] as const;

  for (const [route, heading] of routeHeadings) {
    await page.goto(route);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
});

test("assisted repeated runs produce screenshot diff history", async ({ page, context, request }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);
  await request.patch("/api/settings", {
    headers: {
      "x-otacation-operator": "e2e-admin",
      "x-otacation-role": "admin",
    },
    data: {
      sensitiveArtifactPolicy: "allow-raw-test-only",
    },
  });

  await runAssistedMockFlow(request);
  const second = await runAssistedMockFlow(request);

  expect(second.runDetail.visualDiffs.length).toBeGreaterThan(0);
  expect(second.runDetail.visualDiffs.some((diff: { artifact: { privacy: string } }) => diff.artifact.privacy === "sensitive-raw")).toBeTruthy();
  const reportResponse = await request.get("/api/reports/summary");
  expect(reportResponse.ok()).toBeTruthy();
  const reportPayload = await reportResponse.json();
  expect(reportPayload.report.screenshotDiffs.sensitiveRaw).toBeGreaterThan(0);
  const acceptedBefore = reportPayload.report.visualReview.accepted as number;

  await page.goto(`/runs/${second.runId}`);
  await expect(page.getByRole("heading", { name: "Screenshot Diffs" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open diff report" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Run Artifacts" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open artifact" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Business Change Log" })).toBeVisible();
  const acceptButton = page.getByRole("button", { name: "Accept baseline" }).first();
  await expect(acceptButton).toBeVisible();
  const acceptResponse = page.waitForResponse((response) =>
    response.url().includes("/api/visual-diffs/") &&
    response.url().endsWith("/decision") &&
    response.request().method() === "PATCH"
  );
  await acceptButton.click();
  expect((await acceptResponse).ok()).toBeTruthy();
  await expect(page.getByText("Accepted").first()).toBeVisible();

  const updatedReportResponse = await request.get("/api/reports/summary");
  expect(updatedReportResponse.ok()).toBeTruthy();
  const updatedReportPayload = await updatedReportResponse.json();
  expect(updatedReportPayload.report.visualReview.accepted).toBeGreaterThanOrEqual(acceptedBefore + 1);

  await page.goto("/brokers/fusion-markets");
  await expect(page.getByRole("heading", { name: "Current Requirements" })).toBeVisible();
  await expect(page.getByText("government identity document").first()).toBeVisible();
  await expect(page.getByText("proof of address").first()).toBeVisible();
  await expect(page.getByText("after-poa").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Observed Deep Flow Evidence" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open evidence artifact" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Screenshot Diffs" })).toBeVisible();
  await expect(page.getByText(/Baseline:/).first()).toBeVisible();
  await expect(page.getByText("Accepted").first()).toBeVisible();
});

test("assisted observation updates observed deep-flow evidence", async ({ page, context, request }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);

  const startResponse = await request.post("/api/runs", {
    data: { brokerId: "plus500" },
  });
  expect(startResponse.ok()).toBeTruthy();
  const startPayload = await startResponse.json();
  const materialized = startPayload.runs[0];
  const taskId = materialized.humanTasks[0].id as string;

  const observationResponse = await request.post(`/api/human-tasks/${taskId}/assisted-observation`, {
    data: {
      operator: "e2e-operator",
      stage: "signup",
      url: "https://app.plus500.com/account/questionnaire",
      pageText: "CFD experience financial knowledge source of funds risk acknowledgement",
      fieldHints: ["CFD experience", "Financial knowledge", "Source of funds", "Risk acknowledgement"],
      operatorNotes: "E2E captured non-sensitive suitability schema.",
    },
  });
  expect(observationResponse.ok()).toBeTruthy();

  const profileResponse = await request.get("/api/brokers/plus500/business-profile");
  expect(profileResponse.ok()).toBeTruthy();
  const profilePayload = await profileResponse.json();
  expect(profilePayload.deepFlowEvidence).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        stage: "suitability",
        labels: expect.arrayContaining([
          "deep-flow-stage:suitability",
          "broker-stage:plus500:suitability",
        ]),
      }),
    ]),
  );
  expect(profilePayload.businessDiffs).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        stage: "suitability",
        title: "Initial suitability profile captured",
        afterJson: expect.objectContaining({
          suitabilityQuestions: expect.arrayContaining(["source of funds"]),
        }),
      }),
    ]),
  );

  await page.goto("/brokers/plus500");
  await expect(page.getByRole("heading", { name: "Observed Deep Flow Evidence" })).toBeVisible();
  await expect(page.getByText("broker-stage:plus500:suitability").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Business Change Log" })).toBeVisible();
  await expect(page.getByText("Initial suitability profile captured").first()).toBeVisible();

  await page.goto("/brokers");
  const plus500Row = page.getByRole("row").filter({ hasText: "Plus500" }).first();
  await expect(plus500Row.getByText("1/5").first()).toBeVisible();
  await expect(plus500Row.getByText("partial-deep")).toBeVisible();
  await expect(plus500Row.getByText("1/5 deep stages observed from runs; next profile")).toBeVisible();
});

test("broker profile shows the assisted deep-flow observation plan", async ({ page, context }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);

  await page.goto("/brokers/plus500");

  await expect(page.getByRole("heading", { name: "Assisted Observation Plan" })).toBeVisible();
  await expect(page.getByText("CFD experience").first()).toBeVisible();
  await expect(page.getByText("verification-before-deposit state").first()).toBeVisible();
  await expect(page.getByText("Do not enter or store field values.").first()).toBeVisible();
});

test("human task observation template exposes POA and deposit gate stages", async ({ page, context, request }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);

  const startResponse = await request.post("/api/runs", {
    data: { brokerId: "plus500" },
  });
  expect(startResponse.ok()).toBeTruthy();

  await page.goto("/tasks");
  const plus500Task = page.locator("article.task").filter({ hasText: "Plus500" }).first();
  await expect(plus500Task.getByText("Observation template · Plus500")).toBeVisible();
  await expect(plus500Task.getByRole("button", { name: "KYC" })).toBeVisible();
  await expect(plus500Task.getByRole("button", { name: "POA" })).toBeVisible();
  await expect(plus500Task.getByRole("button", { name: "Deposit" })).toBeVisible();
});

test("closing a browser takeover shows and saves the extracted observation draft", async ({ page, context, request }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);
  let savedObservation: {
    stage?: string;
    url?: string;
    fieldHints?: string[];
    requiredFields?: string[];
    detectedLabels?: string[];
  } | undefined;

  const startResponse = await request.post("/api/runs", {
    data: { brokerId: "plus500" },
  });
  expect(startResponse.ok()).toBeTruthy();

  await page.route("**/api/browser-sessions/*/open", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        openResult: {
          takeoverId: "takeover-e2e",
          currentUrl: "https://app.plus500.com/account/questionnaire",
        },
      }),
    });
  });
  await page.route("**/api/browser-sessions/*/takeovers/takeover-e2e", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        closeResult: {
          closed: true,
          auditMessage: "Closed",
          observationDraft: {
            currentUrl: "https://app.plus500.com/account/questionnaire",
            suggestedStage: "suitability",
            fieldHints: ["CFD experience", "Financial knowledge"],
            snapshotJson: {
              requiredFields: ["cfd experience", "financial knowledge"],
            },
            detectedLabels: ["deep-flow-stage:suitability", "broker-stage:plus500:suitability"],
          },
        },
      }),
    });
  });
  await page.route("**/api/human-tasks/*/assisted-observation", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    savedObservation = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        observation: {
          id: "assisted-observation-e2e",
          stage: savedObservation?.stage,
          url: savedObservation?.url,
        },
      }),
    });
  });

  await page.goto("/tasks");
  const plus500Task = page.locator("article.task").filter({ hasText: "Plus500" }).first();
  await plus500Task.getByRole("button", { name: "Open browser" }).click();
  await plus500Task.getByRole("button", { name: "Close + save" }).click();

  await expect(plus500Task.getByText("Observation draft")).toBeVisible();
  await expect(plus500Task.getByText("https://app.plus500.com/account/questionnaire")).toBeVisible();
  await expect(plus500Task.getByText("deep-flow-stage:suitability")).toBeVisible();
  await expect(plus500Task.getByText("CFD experience")).toBeVisible();
  await plus500Task.getByRole("button", { name: "Save draft observation" }).click();

  await expect.poll(() => savedObservation).toMatchObject({
    stage: "suitability",
    url: "https://app.plus500.com/account/questionnaire",
    fieldHints: ["CFD experience", "Financial knowledge"],
    requiredFields: ["cfd experience", "financial knowledge"],
    detectedLabels: ["deep-flow-stage:suitability", "broker-stage:plus500:suitability"],
  });
});

test("manual batch creation sends the selected live-probe mode", async ({ page, context }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);
  let submittedMode: string | undefined;

  await page.route("**/api/run-batches", async (route) => {
    if (route.request().method() === "POST") {
      submittedMode = route.request().postDataJSON().mode;
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ batch: { id: "batch-test" }, queueItems: [] }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/batches");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("button", { name: "Create manual batch" })).toBeEnabled();
  await page.getByRole("button", { name: "Live probe batch" }).click();
  await page.getByRole("button", { name: "Create manual batch" }).click();

  await expect.poll(() => submittedMode).toBe("live-probe");
});

test("manual batch creation sends selected broker ids only", async ({ page, context }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);
  let submittedBrokerIds: string[] | undefined;

  await page.route("**/api/run-batches", async (route) => {
    if (route.request().method() === "POST") {
      submittedBrokerIds = route.request().postDataJSON().brokerIds;
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ batch: { id: "batch-test" }, queueItems: [] }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/batches");
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Broker selection", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clear brokers" }).click();
  await page.getByLabel("Plus500").check();
  await page.getByRole("button", { name: "Create manual batch" }).click();

  await expect.poll(() => submittedBrokerIds).toEqual(["plus500"]);
});

test("settings save sends selected default run mode", async ({ page, context }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);
  let submittedDefaultRunMode: string | undefined;
  const controlledInputWarnings: string[] = [];
  page.on("console", (message) => {
    const text = message.text();
    if (text.includes("controlled input")) {
      controlledInputWarnings.push(text);
    }
  });

  await page.route("**/api/settings", async (route) => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON();
      submittedDefaultRunMode = body.defaultRunMode;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          settings: {
            artifactRetentionDays: body.artifactRetentionDays,
            testPersonaRef: body.testPersonaRef,
            credentialVaultRef: body.credentialVaultRef,
            scheduleEnabled: body.scheduleEnabled,
            sensitiveArtifactPolicy: body.sensitiveArtifactPolicy,
            defaultRunMode: body.defaultRunMode,
          },
        }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/settings");
  await page.waitForLoadState("networkidle");
  const defaultRunMode = page.getByLabel("Default run mode");
  await defaultRunMode.selectOption("live-probe");
  await expect(defaultRunMode).toHaveValue("live-probe");
  await page.getByRole("button", { name: "Save settings" }).click();

  await expect.poll(() => submittedDefaultRunMode).toBe("live-probe");
  expect(controlledInputWarnings).toEqual([]);
});

test("settings save sends edited schedule expression", async ({ page, context }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);
  let submittedScheduleCron: string | undefined;

  await page.route("**/api/settings", async (route) => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON();
      submittedScheduleCron = body.scheduleCron;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          settings: {
            artifactRetentionDays: body.artifactRetentionDays,
            testPersonaRef: body.testPersonaRef,
            credentialVaultRef: body.credentialVaultRef,
            scheduleEnabled: body.scheduleEnabled,
            scheduleCron: body.scheduleCron,
            sensitiveArtifactPolicy: body.sensitiveArtifactPolicy,
            defaultRunMode: body.defaultRunMode,
          },
        }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/settings");
  await page.waitForLoadState("networkidle");
  const scheduleExpression = page.getByLabel("Schedule expression");
  await scheduleExpression.fill("30 6 * * *");
  await page.getByRole("button", { name: "Save settings" }).click();

  await expect.poll(() => submittedScheduleCron).toBe("30 6 * * *");
});

test("settings save sends explicit security audit headers", async ({ page, context }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);
  let submittedOperator: string | undefined;
  let submittedRole: string | undefined;

  await page.route("**/api/settings", async (route) => {
    if (route.request().method() === "PATCH") {
      const headers = route.request().headers();
      submittedOperator = headers["x-otacation-operator"];
      submittedRole = headers["x-otacation-role"];
      const body = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          settings: {
            artifactRetentionDays: body.artifactRetentionDays,
            testPersonaRef: body.testPersonaRef,
            credentialVaultRef: body.credentialVaultRef,
            scheduleEnabled: body.scheduleEnabled,
            scheduleCron: body.scheduleCron,
            sensitiveArtifactPolicy: body.sensitiveArtifactPolicy,
            defaultRunMode: body.defaultRunMode,
          },
        }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/settings");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Save settings" }).click();

  await expect.poll(() => submittedOperator).toBe("local-operator");
  await expect.poll(() => submittedRole).toBe("admin");
});

test("email human task can be completed from attached inbox evidence", async ({ page, context, request }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);

  const startResponse = await request.post("/api/runs", {
    data: { brokerId: "fusion-markets" },
  });
  expect(startResponse.ok()).toBeTruthy();
  const startPayload = await startResponse.json();
  const materialized = startPayload.runs[0];
  const taskId = materialized.humanTasks[0].id as string;
  const subject = `Verify Fusion Markets account ${Date.now()}`;

  const evidenceResponse = await request.post(`/api/human-tasks/${taskId}/inbox-evidence`, {
    data: {
      operator: "e2e-operator",
      subject,
      text: "Fusion Markets verification code 123456. Open https://example.test/fusion-verify?token=e2e to confirm.",
      html: "",
    },
  });
  expect(evidenceResponse.ok()).toBeTruthy();

  let submittedNotes: string | undefined;
  await page.route(`**/api/human-tasks/${taskId}/complete`, async (route) => {
    submittedNotes = route.request().postDataJSON().notes;
    await route.continue();
  });
  await page.goto("/tasks");
  const taskCard = page.locator("article.task").filter({ hasText: subject });
  await expect(taskCard).toBeVisible();

  const completeResponse = page.waitForResponse((response) =>
    response.url().includes(`/api/human-tasks/${taskId}/complete`) &&
    response.request().method() === "POST"
  );
  await taskCard.getByRole("button", { name: "Complete with inbox evidence" }).click();
  const response = await completeResponse;
  expect(response.ok()).toBeTruthy();
  expect(submittedNotes).toBe("Authorized inbox evidence attached (1 item); operator confirmed email checkpoint.");
});

test("business change log filters latest business diffs", async ({ page, context, request }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);

  await runAssistedMockFlow(request);
  const diffResponse = await request.get("/api/business-diffs");
  expect(diffResponse.ok()).toBeTruthy();
  const diffPayload = await diffResponse.json();
  expect(diffPayload.businessDiffs.length).toBeGreaterThan(0);
  const diff = diffPayload.businessDiffs[0] as {
    title: string;
    severity: string;
    decision: string;
    stage: string;
  };

  await page.goto(`/business-diffs?severity=${diff.severity}&decision=${diff.decision}&stage=${diff.stage}`);

  await expect(page.getByRole("heading", { name: "Business Change Log" })).toBeVisible();
  await expect(page.getByLabel("Severity filter")).toHaveValue(diff.severity);
  await expect(page.getByLabel("Decision filter")).toHaveValue(diff.decision);
  await expect(page.getByLabel("Stage filter")).toHaveValue(diff.stage);
  await expect(page.getByText(diff.title).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Open broker profile" }).first()).toBeVisible();
});

test("security audit log filters settings policy events", async ({ page, context, request }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);

  const updateResponse = await request.patch("/api/settings", {
    headers: {
      "x-otacation-operator": "security-e2e-admin",
      "x-otacation-role": "admin",
    },
    data: {
      sensitiveArtifactPolicy: "redacted-only",
      updatedBy: "ignored-body-operator",
    },
  });
  expect(updateResponse.ok()).toBeTruthy();

  await page.goto("/security-audit?outcome=allowed&role=admin&resourceType=automation_settings");

  await expect(page.getByRole("heading", { name: "Security Audit Log" })).toBeVisible();
  await expect(page.getByLabel("Outcome filter")).toHaveValue("allowed");
  await expect(page.getByLabel("Role filter")).toHaveValue("admin");
  await expect(page.getByLabel("Resource filter")).toHaveValue("automation_settings");
  await expect(page.getByText("settings.security-policy.update").first()).toBeVisible();
  await expect(page.getByText("security-e2e-admin").first()).toBeVisible();

  await request.patch("/api/settings", {
    headers: {
      "x-otacation-operator": "security-e2e-admin",
      "x-otacation-role": "admin",
    },
    data: {
      sensitiveArtifactPolicy: "allow-raw-test-only",
    },
  });
});
