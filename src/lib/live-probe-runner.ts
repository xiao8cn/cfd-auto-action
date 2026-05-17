import fs from "node:fs/promises";
import path from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright";
import {
  getBrokerScriptProfile,
  selectSignupCandidateForProfile,
  shouldHandoffAtSignup,
  type BrokerScriptProfile,
  type MatchedSignupCandidate,
  type SignupCandidate,
} from "@/lib/broker-script-profiles";
import { storeArtifactFile } from "@/lib/artifact-storage";
import { createBrowserSessionForTask } from "@/lib/browser-session";
import { persistBrowserSessionFiles } from "@/lib/browser-session-files";
import { createArtifactPolicy } from "@/lib/privacy";
import type { Artifact, BrowserSession, BrokerTarget, HumanTask, MaterializedLiveProbe, FlowStep } from "@/lib/types";

type ProbeDetection = {
  blockedReason?: HumanTask["reason"];
  signupUrl?: string;
  labels: string[];
};

export async function runLiveProbe(target: BrokerTarget): Promise<MaterializedLiveProbe> {
  const startedAt = new Date().toISOString();
  const runId = `run-${target.id}-${Date.now()}`;
  const scriptProfile = getBrokerScriptProfile(target.id);
  const artifactRoot = process.env.ARTIFACT_ROOT ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "artifacts");
  const runArtifactDir = path.join(artifactRoot, runId);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    userAgent: "OtacationResearchBot/0.1 (+local internal workflow; no verification bypass)",
  });
  const page = await context.newPage();

  const steps: FlowStep[] = [
    {
      id: `${runId}-step-1`,
      runId,
      stage: "source-monitor",
      url: target.bestBrokersReviewUrl,
      status: "passed",
      startedAt,
      endedAt: new Date().toISOString(),
      detectedLabels: ["BestBrokers CFD source", `Rank ${target.bestBrokersRank}`, `script-profile:${scriptProfile.id}`],
      notes: `Using BestBrokers CFD Brokers source attributes: ${target.jurisdictions.join(", ") || "regulators not parsed"}.`,
      sensitive: false,
    },
  ];
  const artifacts: Artifact[] = [];
  const humanTasks: HumanTask[] = [];
  const browserSessions: BrowserSession[] = [];

  try {
    const gotoStartedAt = new Date().toISOString();
    const response = await page.goto(target.canonicalUrl, {
      waitUntil: "domcontentloaded",
      timeout: 45_000,
    });
    await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => undefined);

    const detection = await detectOnboardingSignals(page, scriptProfile);
    const siteStatus = detection.blockedReason ? "paused" : response?.ok() === false ? "failed" : "passed";
    const siteStep: FlowStep = {
      id: `${runId}-step-2`,
      runId,
      stage: "official-site",
      url: page.url(),
      status: siteStatus,
      startedAt: gotoStartedAt,
      endedAt: new Date().toISOString(),
      detectedLabels: detection.labels,
      notes: detection.blockedReason
        ? `Defensive verification detected (${detection.blockedReason}); runner paused without bypassing.`
        : `Official site reached with HTTP status ${response?.status() ?? "unknown"}.`,
      sensitive: false,
    };
    steps.push(siteStep);

    await fs.mkdir(runArtifactDir, { recursive: true });
    const screenshotPath = path.join(runArtifactDir, "official-site.png");
    await page.screenshot({ path: screenshotPath, fullPage: false });
    const storedScreenshotUri = await storeArtifactFile(screenshotPath, {
      runId,
      fileName: "official-site.png",
    });
    artifacts.push(
      createArtifactPolicy({
        runId,
        stepId: siteStep.id,
        kind: "screenshot",
        stage: "official-site",
        url: page.url(),
        requestedUri: storedScreenshotUri,
        labels: detection.labels,
      }),
    );

    const htmlPath = path.join(runArtifactDir, "official-site.html");
    await fs.writeFile(htmlPath, await page.content(), "utf8");
    const storedHtmlUri = await storeArtifactFile(htmlPath, {
      runId,
      fileName: "official-site.html",
    });
    artifacts.push({
      id: `artifact-${siteStep.id}-html-snapshot`,
      runId,
      stepId: siteStep.id,
      kind: "html-snapshot",
      privacy: "non-sensitive",
      uri: storedHtmlUri,
      createdAt: new Date().toISOString(),
      retentionDays: 30,
    });

    if (detection.blockedReason) {
      const task = createHumanTask(target, runId, detection.blockedReason, page.url());
      humanTasks.push(task);
      browserSessions.push(await createPersistedBrowserSession(context, task, {
        handoffUrl: page.url(),
        pausedStage: "official-site",
        createdAt: task.createdAt,
      }));
      return {
        run: {
          id: runId,
          brokerId: target.id,
          brokerName: target.name,
          startedAt,
          status: "paused",
          environment: "local-dev",
          summary: `Paused at defensive verification (${detection.blockedReason}). Human operator required.`,
        },
        steps,
        artifacts,
        humanTasks,
        browserSessions,
      };
    }

    if (detection.signupUrl) {
      const handoffPlan = buildSignupHandoffPlan({
        profile: scriptProfile,
        runId,
        signupUrl: detection.signupUrl,
        startedAt: new Date().toISOString(),
      });

      if (handoffPlan) {
        steps.push(handoffPlan.step);
        const task = createHumanTask(target, runId, handoffPlan.taskReason, detection.signupUrl, handoffPlan.instructions);
        humanTasks.push(task);
        browserSessions.push(await createPersistedBrowserSession(context, task, {
          handoffUrl: detection.signupUrl,
          pausedStage: "signup",
          createdAt: task.createdAt,
        }));
        return {
          run: {
            id: runId,
            brokerId: target.id,
            brokerName: target.name,
            startedAt,
            status: "paused",
            environment: "local-dev",
            summary: `Signup entry discovered for assisted continuation: ${detection.signupUrl}`,
          },
          steps,
          artifacts,
          humanTasks,
          browserSessions,
        };
      }

      steps.push({
        id: `${runId}-step-3`,
        runId,
        stage: "signup",
        url: detection.signupUrl,
        status: "pending",
        startedAt: new Date().toISOString(),
        detectedLabels: ["signup-entry"],
        notes: "Signup entry was discovered but not submitted. Live probe stops before account creation.",
        sensitive: false,
      });
    }

    if (!detection.signupUrl) {
      const task = createHumanTask(target, runId, "manual-review", page.url());
      humanTasks.push(task);
      browserSessions.push(await createPersistedBrowserSession(context, task, {
        handoffUrl: page.url(),
        pausedStage: "official-site",
        createdAt: task.createdAt,
      }));
    }

    return {
      run: {
        id: runId,
        brokerId: target.id,
        brokerName: target.name,
        startedAt,
        endedAt: new Date().toISOString(),
        status: detection.signupUrl ? "completed" : "paused",
        environment: "local-dev",
        summary: detection.signupUrl
          ? `Official site probe completed. Signup entry discovered: ${detection.signupUrl}`
          : "Official site probe completed, but signup entry was not confidently detected. Analyst review required.",
      },
      steps,
      artifacts,
      humanTasks,
      browserSessions,
    };
  } catch (err) {
    steps.push({
      id: `${runId}-step-${steps.length + 1}`,
      runId,
      stage: "official-site",
      url: target.canonicalUrl,
      status: "failed",
      startedAt,
      endedAt: new Date().toISOString(),
      detectedLabels: ["navigation-error"],
      notes: err instanceof Error ? err.message : String(err),
      sensitive: false,
    });

    return {
      run: {
        id: runId,
        brokerId: target.id,
        brokerName: target.name,
        startedAt,
        endedAt: new Date().toISOString(),
        status: "failed",
        environment: "local-dev",
        summary: `Live probe failed: ${err instanceof Error ? err.message : String(err)}`,
      },
      steps,
      artifacts,
      humanTasks,
      browserSessions,
    };
  } finally {
    await context.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  }
}

async function createPersistedBrowserSession(
  context: BrowserContext,
  task: HumanTask,
  options: Parameters<typeof createBrowserSessionForTask>[1],
) {
  const session = createBrowserSessionForTask(task, options);
  return persistBrowserSessionFiles(session, await context.storageState());
}

export async function detectOnboardingSignals(page: Page, profile = getBrokerScriptProfile("generic")): Promise<ProbeDetection> {
  const title = await page.title().catch(() => "");
  const bodyText = await page.locator("body").innerText({ timeout: 5_000 }).catch(() => "");
  const labels = [title ? `title:${title.slice(0, 80)}` : "title:unknown", `script-profile:${profile.id}`];
  const lowerText = `${title}\n${bodyText}`.toLowerCase();

  const blockedReason = detectDefensiveCheckpoint(lowerText);
  if (blockedReason) {
    return { blockedReason, labels: [...labels, `defensive:${blockedReason}`] };
  }

  const signupCandidate = await findSignupCandidate(page, profile);
  return {
    signupUrl: signupCandidate?.href,
    labels: signupCandidate
      ? [...labels, "signup-entry-detected", `signup-match:${signupCandidate.matchedBy}`, `signup-hint:${signupCandidate.matchedHint ?? "unknown"}`]
      : [...labels, "signup-entry-missing"],
  };
}

export function selectSignupCandidate(candidates: SignupCandidate[], profile = getBrokerScriptProfile("generic")) {
  const match = selectSignupCandidateForProfile(profile, candidates);
  return match ? { text: match.text, href: match.href } : undefined;
}

export function buildSignupHandoffPlan({
  profile,
  runId,
  signupUrl,
  startedAt,
}: {
  profile: BrokerScriptProfile;
  runId: string;
  signupUrl: string;
  startedAt: string;
}): { step: FlowStep; taskReason: HumanTask["reason"]; instructions: string } | undefined {
  if (!shouldHandoffAtSignup(profile)) {
    return undefined;
  }

  return {
    step: {
      id: `${runId}-step-3`,
      runId,
      stage: "signup",
      url: signupUrl,
      status: "paused",
      startedAt,
      detectedLabels: ["signup-entry", "assisted-signup-handoff", `script-profile:${profile.id}`],
      notes: "Signup entry was discovered. Operator must continue in the same browser session; no account details are submitted automatically.",
      sensitive: false,
    },
    taskReason: "manual-review",
    instructions:
      "Continue from the discovered signup entry in the same browser session. Complete only authorized test-account steps and stop at defensive verification, email, MFA, KYC, POA, or liveness checkpoints.",
  };
}

export function detectDefensiveCheckpoint(content: string): HumanTask["reason"] | undefined {
  const lowerText = content.toLowerCase();

  if (/cloudflare|checking your browser|turnstile/.test(lowerText)) {
    return "cloudflare";
  }
  if (/captcha|recaptcha|hcaptcha/.test(lowerText)) {
    return "captcha";
  }
  if (/slider|slide to|drag.*verify|verify.*drag/.test(lowerText)) {
    return "slider";
  }
  if (/verify.*email|email.*verification|verification link|check your email/.test(lowerText)) {
    return "email";
  }
  if (/\bmfa\b|two-factor|2fa|authenticator|one-time password|otp/.test(lowerText)) {
    return "mfa";
  }
  if (/liveness|face verification|facial verification|selfie|camera check/.test(lowerText)) {
    return "liveness";
  }
  if (/passport|national id|identity document|driver'?s license|proof of identity/.test(lowerText)) {
    return "kyc";
  }
  if (/proof of address|utility bill|bank statement|address verification/.test(lowerText)) {
    return "poa";
  }
  if (/verify you are human/.test(lowerText)) {
    return "cloudflare";
  }

  return undefined;
}

async function findSignupCandidate(page: Page, profile: BrokerScriptProfile): Promise<MatchedSignupCandidate | undefined> {
  const candidates = await page
    .locator("a, button")
    .evaluateAll((elements) =>
      elements
        .map((element) => {
          const text = (element.textContent ?? "").trim();
          const href = element instanceof HTMLAnchorElement ? element.href : "";
          return { text, href };
        })
        .filter((item) => item.text || item.href),
    )
    .catch(() => []);

  return selectSignupCandidateForProfile(profile, candidates);
}

function createHumanTask(
  target: BrokerTarget,
  runId: string,
  reason: HumanTask["reason"],
  url: string,
  instructions?: string,
): HumanTask {
  return {
    id: `task-${runId}-1`,
    runId,
    brokerId: target.id,
    brokerName: target.name,
    reason,
    browserSessionRef: `pw-session-${runId}`,
    instructions: instructions ??
      reason === "manual-review"
        ? "Review the captured official-site artifact and add a broker-specific signup selector or URL."
        : "Complete the defensive verification manually in an authorized browser session. Do not use bypass or CAPTCHA-solving services.",
    status: "open",
    createdAt: new Date().toISOString(),
    auditTrail: [`Live probe paused at ${url} for ${reason}.`],
  };
}
