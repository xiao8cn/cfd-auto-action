import fs from "node:fs/promises";
import path from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright";
import { getAssistedObservationTemplate } from "@/lib/assisted-observation-template";
import {
  getBrokerScriptProfile,
  rankSignupCandidatesForProfile,
  selectSignupCandidateForProfile,
  shouldHandoffAtSignup,
  type BrokerScriptProfile,
  type RankedSignupCandidate,
  type SignupCandidate,
} from "@/lib/broker-script-profiles";
import { storeArtifactFile } from "@/lib/artifact-storage";
import { businessLabelsFromPageText } from "@/lib/business-labels";
import { createBrowserSessionForTask } from "@/lib/browser-session";
import { persistBrowserSessionFiles } from "@/lib/browser-session-files";
import { pageControlMetadataFromElements, pageFieldHintsFromFrameControlMetadata } from "@/lib/page-field-hints";
import { createArtifactPolicy } from "@/lib/privacy";
import type { Artifact, BrowserSession, BrokerTarget, HumanTask, MaterializedLiveProbe, FlowStep } from "@/lib/types";

type ProbeDetection = {
  blockedReason?: HumanTask["reason"];
  signupUrl?: string;
  signupCandidate?: SignupCandidate;
  samePageHandoff?: boolean;
  labels: string[];
  observation: LiveProbeObservation;
};

export type LiveProbeObservation = {
  profileId: string;
  profileVersion: string;
  title: string;
  currentUrl: string;
  blockedReason?: HumanTask["reason"];
  candidateCount: number;
  confidence: "high" | "medium" | "low" | "blocked";
  maintenanceStatus: "profile-ok" | "generic-fallback" | "manual-review" | "defensive-pause";
  selectedSignupText?: string;
  selectedSignupUrl?: string;
  selectedMatchBy?: "profile" | "generic";
  selectedMatchedHint?: string;
  topCandidates: RankedSignupCandidate[];
  recommendations: string[];
};

export type SignupPreflightResult = {
  status: "reached" | "blocked" | "navigation-failed";
  url: string;
  title: string;
  blockedReason?: HumanTask["reason"];
  humanTaskReason: HumanTask["reason"];
  labels: string[];
  notes: string;
  navigationError?: string;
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

    const observationPath = path.join(runArtifactDir, "live-probe-observation.json");
    await fs.writeFile(observationPath, `${JSON.stringify(detection.observation, null, 2)}\n`, "utf8");
    const storedObservationUri = await storeArtifactFile(observationPath, {
      runId,
      fileName: "live-probe-observation.json",
    });
    artifacts.push({
      id: `artifact-${siteStep.id}-live-probe-observation`,
      runId,
      stepId: siteStep.id,
      kind: "console-log",
      privacy: "non-sensitive",
      uri: storedObservationUri,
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
        samePageHandoff: detection.samePageHandoff,
      });

      if (handoffPlan) {
        const preflight = await runSignupPreflight(page, detection.signupUrl, {
          businessLabelScope: detection.samePageHandoff ? "field-hints-only" : "body-and-field-hints",
          samePageSignupText: detection.samePageHandoff ? detection.signupCandidate?.text : undefined,
        });
        const signupStep: FlowStep = {
          ...handoffPlan.step,
          url: preflight.url,
          status: preflight.status === "navigation-failed" ? "failed" : "paused",
          endedAt: new Date().toISOString(),
          detectedLabels: [...handoffPlan.step.detectedLabels, ...preflight.labels],
          notes: `${handoffPlan.step.notes} ${preflight.notes}`,
        };
        steps.push(signupStep);
        await capturePageArtifacts({
          page,
          runId,
          runArtifactDir,
          step: signupStep,
          fileBaseName: "signup-preflight",
          labels: signupStep.detectedLabels,
          artifacts,
        });
        const observationSteps = createSignupPreflightObservationSteps({
          preflight,
          profile: scriptProfile,
          runId,
          startedAt: new Date().toISOString(),
          startingSequence: steps.length + 1,
        });
        for (const observationStep of observationSteps) {
          steps.push(observationStep);
          const fileBaseName = signupObservationArtifactFileBaseName(observationStep);
          if (fileBaseName) {
            await capturePageArtifacts({
              page,
              runId,
              runArtifactDir,
              step: observationStep,
              fileBaseName,
              labels: observationStep.detectedLabels,
              artifacts,
            });
          }
        }

        const task = createHumanTask(
          target,
          runId,
          preflight.humanTaskReason,
          preflight.url,
          instructionsForSignupPreflight(handoffPlan.instructions, preflight),
        );
        humanTasks.push(task);
        browserSessions.push(await createPersistedBrowserSession(context, task, {
          handoffUrl: preflight.url,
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
            summary: preflight.blockedReason
              ? `Signup preflight paused at ${preflight.blockedReason}: ${preflight.url}`
              : `Signup preflight ready for assisted continuation: ${preflight.url}`,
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

async function runSignupPreflight(
  page: Page,
  signupUrl: string,
  options: {
    businessLabelScope?: SignupPreflightBusinessLabelScope;
    samePageSignupText?: string;
  } = {},
): Promise<SignupPreflightResult> {
  let navigationError: string | undefined;
  const preflightLabels: string[] = [];
  await page.goto(signupUrl, { waitUntil: "domcontentloaded", timeout: 35_000 })
    .catch((err: unknown) => {
      navigationError = err instanceof Error ? err.message : String(err);
      return undefined;
    });
  await page.waitForLoadState("networkidle", { timeout: 6_000 }).catch(() => undefined);
  if (!navigationError && options.samePageSignupText) {
    preflightLabels.push(...await attemptSamePageSignupClick(page, options.samePageSignupText));
  }

  return classifySignupPreflight({
    title: await page.title().catch(() => ""),
    bodyText: await page.locator("body").innerText({ timeout: 5_000 }).catch(() => ""),
    currentUrl: page.url() || signupUrl,
    fieldHints: await extractFieldHints(page),
    navigationError,
    businessLabelScope: options.businessLabelScope,
    preflightLabels,
  });
}

type SignupPreflightBusinessLabelScope = "body-and-field-hints" | "field-hints-only";

export function classifySignupPreflight(input: {
  title: string;
  bodyText: string;
  currentUrl: string;
  fieldHints?: string[];
  navigationError?: string;
  businessLabelScope?: SignupPreflightBusinessLabelScope;
  preflightLabels?: string[];
}): SignupPreflightResult {
  const blockedReason = input.navigationError
    ? undefined
    : detectDefensiveCheckpoint(`${input.title}\n${input.bodyText}`);
  const status = input.navigationError
    ? "navigation-failed"
    : blockedReason
      ? "blocked"
      : "reached";
  const humanTaskReason = blockedReason ?? "manual-review";
  const labels = [
    "signup-preflight",
    `signup-preflight:${status}`,
    input.title ? `title:${input.title.slice(0, 80)}` : "title:unknown",
    ...(input.preflightLabels ?? []),
    ...(blockedReason ? [`defensive:${blockedReason}`] : []),
    ...(input.navigationError ? ["navigation-error"] : []),
    ...businessLabelsFromPageText({
      bodyText: input.businessLabelScope === "field-hints-only" ? "" : input.bodyText,
      fieldHints: input.fieldHints,
    }),
  ];

  return {
    status,
    url: input.currentUrl,
    title: input.title,
    blockedReason,
    humanTaskReason,
    labels,
    notes: input.navigationError
      ? `Signup preflight navigation failed without submitting forms: ${input.navigationError}`
      : blockedReason
        ? `Signup preflight reached a ${blockedReason} checkpoint. Human operator must continue without bypass services.`
        : "Signup preflight reached the entry page without submitting forms. Human operator must continue from this browser session.",
    navigationError: input.navigationError,
  };
}

async function attemptSamePageSignupClick(page: Page, text: string) {
  const cleanText = text.trim();
  if (!cleanText) {
    return ["signup-preflight:same-page-click-skipped"];
  }

  try {
    await page
      .locator("a, button, [role=button]")
      .filter({ hasText: cleanText })
      .first()
      .click({ timeout: 5_000 });
    await page.waitForLoadState("domcontentloaded", { timeout: 5_000 }).catch(() => undefined);
    await page.waitForLoadState("networkidle", { timeout: 6_000 }).catch(() => undefined);
    return ["signup-preflight:same-page-click-attempted"];
  } catch {
    return ["signup-preflight:same-page-click-failed"];
  }
}

async function extractFieldHints(page: Page): Promise<string[]> {
  const frameControls = await Promise.all(
    page.frames().map((frame) =>
      frame
        .locator("input, select, textarea, button, [role=radio], [role=checkbox], [role=option]")
        .evaluateAll(pageControlMetadataFromElements)
        .catch(() => []),
    ),
  );
  return pageFieldHintsFromFrameControlMetadata(frameControls);
}

export async function detectOnboardingSignals(page: Page, profile = getBrokerScriptProfile("generic")): Promise<ProbeDetection> {
  const title = await page.title().catch(() => "");
  const bodyText = await page.locator("body").innerText({ timeout: 5_000 }).catch(() => "");
  const currentUrl = page.url();
  const labels = [title ? `title:${title.slice(0, 80)}` : "title:unknown", `script-profile:${profile.id}`];
  const lowerText = `${title}\n${bodyText}`.toLowerCase();
  const candidates = await extractSignupCandidates(page);
  const observationBase = {
    profile,
    title,
    currentUrl,
    allCandidates: candidates,
  };

  const blockedReason = detectDefensiveCheckpoint(lowerText);
  if (blockedReason) {
    const observation = createLiveProbeObservation({ ...observationBase, blockedReason });
    return {
      blockedReason,
      labels: [...labels, `defensive:${blockedReason}`, ...labelsForObservation(observation)],
      observation,
    };
  }

  const signupCandidate = rankSignupCandidatesForProfile(profile, candidates)[0];
  const signupUrl = resolveSignupCandidateUrl(signupCandidate, currentUrl);
  const samePageHandoff = shouldAttemptSamePageSignupClick(signupCandidate, signupUrl, currentUrl);
  const observation = createLiveProbeObservation(observationBase);
  return {
    signupUrl,
    signupCandidate,
    samePageHandoff,
    labels: signupCandidate
      ? [
          ...labels,
          "signup-entry-detected",
          ...(samePageHandoff ? ["signup-entry:same-page-handoff"] : []),
          `signup-match:${signupCandidate.matchedBy}`,
          `signup-hint:${signupCandidate.matchedHint ?? "unknown"}`,
          ...labelsForObservation(observation),
        ]
      : [...labels, "signup-entry-missing", ...labelsForObservation(observation)],
    observation,
  };
}

export function shouldAttemptSamePageSignupClick(
  candidate: SignupCandidate | undefined,
  signupUrl: string | undefined,
  currentUrl: string,
) {
  if (!candidate || !signupUrl || signupUrl !== currentUrl) {
    return false;
  }
  const href = candidate.href.trim();
  return !href || href === "#" || /^javascript:/i.test(href);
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
  samePageHandoff = false,
}: {
  profile: BrokerScriptProfile;
  runId: string;
  signupUrl: string;
  startedAt: string;
  samePageHandoff?: boolean;
}): { step: FlowStep; taskReason: HumanTask["reason"]; instructions: string } | undefined {
  if (!shouldHandoffAtSignup(profile)) {
    return undefined;
  }

  const detectedLabels = ["signup-entry", "assisted-signup-handoff", `script-profile:${profile.id}`];
  if (samePageHandoff) {
    detectedLabels.push("signup-entry:same-page-handoff");
  }

  return {
    step: {
      id: `${runId}-step-3`,
      runId,
      stage: "signup",
      url: signupUrl,
      status: "paused",
      startedAt,
      detectedLabels,
      notes: samePageHandoff
        ? "Signup entry was discovered as a same page button. Operator must continue in the same browser session; no account details are submitted automatically."
        : "Signup entry was discovered. Operator must continue in the same browser session; no account details are submitted automatically.",
      sensitive: false,
    },
    taskReason: "manual-review",
    instructions: [
      "Continue from the discovered signup entry in the same browser session.",
      "Complete only authorized test-account steps and stop at defensive verification, email, MFA, KYC, POA, or liveness checkpoints.",
      buildAssistedObservationGuidance(profile),
    ].join(" "),
  };
}

export function resolveSignupCandidateUrl(
  candidate: SignupCandidate | undefined,
  currentUrl: string,
): string | undefined {
  if (!candidate) {
    return undefined;
  }

  const href = candidate.href.trim();
  if (!href || href === "#" || /^javascript:/i.test(href)) {
    return currentUrl || undefined;
  }
  return href;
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
  if (/verify.{0,80}email|email.{0,80}verification|verification link|check your email|email code/.test(lowerText)) {
    return "email";
  }
  if (/\bmfa\b|two-factor|2fa|authenticator|one-time password|otp/.test(lowerText)) {
    return "mfa";
  }
  if (/liveness|face verification|facial verification|selfie|camera check/.test(lowerText)) {
    return "liveness";
  }
  if (
    /\b(deposit|funding|payment)\b.{0,80}\b(locked|disabled|unavailable)\b.{0,80}\buntil\b.{0,80}\b(kyc|identity verification|verification|verify your identity|proof of address)\b/.test(lowerText)
  ) {
    return undefined;
  }
  if (
    /proof of identity|identity verification|verify your identity/.test(lowerText)
    || /\b(upload|submit|provide|verify)\b.{0,100}\b(passport|national id|identity document|driver'?s license)\b/.test(lowerText)
    || /\b(passport|national id|identity document|driver'?s license)\b.{0,100}\b(upload|submit|provide|verify)\b/.test(lowerText)
  ) {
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

async function extractSignupCandidates(page: Page): Promise<SignupCandidate[]> {
  return page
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
}

export function createLiveProbeObservation(input: {
  profile: BrokerScriptProfile;
  title: string;
  currentUrl: string;
  allCandidates: SignupCandidate[];
  blockedReason?: HumanTask["reason"];
}): LiveProbeObservation {
  const topCandidates = rankSignupCandidatesForProfile(input.profile, input.allCandidates).slice(0, 5);
  const selected = topCandidates[0];
  const confidence = input.blockedReason
    ? "blocked"
    : selected?.matchedBy === "profile"
      ? "high"
      : selected?.matchedBy === "generic"
        ? "medium"
        : "low";
  const maintenanceStatus = input.blockedReason
    ? "defensive-pause"
    : selected?.matchedBy === "profile"
      ? "profile-ok"
      : selected?.matchedBy === "generic"
        ? "generic-fallback"
        : "manual-review";

  return {
    profileId: input.profile.id,
    profileVersion: input.profile.version,
    title: input.title,
    currentUrl: input.currentUrl,
    blockedReason: input.blockedReason,
    candidateCount: input.allCandidates.length,
    confidence,
    maintenanceStatus,
    selectedSignupText: selected?.text,
    selectedSignupUrl: resolveSignupCandidateUrl(selected, input.currentUrl),
    selectedMatchBy: selected?.matchedBy,
    selectedMatchedHint: selected?.matchedHint,
    topCandidates,
    recommendations: recommendationsForObservation({
      blockedReason: input.blockedReason,
      selected,
      candidateCount: input.allCandidates.length,
    }),
  };
}

export function createSignupProfileObservationStep({
  preflight,
  profile,
  runId,
  startedAt,
  sequence,
}: {
  preflight: SignupPreflightResult;
  profile: BrokerScriptProfile;
  runId: string;
  startedAt: string;
  sequence: number;
}): FlowStep | undefined {
  if (preflight.status !== "reached" || !hasProfileFormSignals(preflight.labels)) {
    return undefined;
  }

  const profileHint = profile.deepFlowHints.find((hint) => hint.stage === "profile");
  const detectedLabels = [
    "deep-flow-stage:profile",
    `broker-stage:${profile.brokerId}:profile`,
    ...(profileHint ? [`deep-flow-hint:${profileHint.id}`] : []),
    "profile-form-observed:signup-preflight",
    ...preflight.labels.filter((label) => !label.startsWith("signup-preflight")),
  ];

  return {
    id: `${runId}-step-${sequence}`,
    runId,
    stage: "profile",
    url: preflight.url,
    status: "passed",
    startedAt,
    endedAt: startedAt,
    detectedLabels: [...new Set(detectedLabels)],
    notes: "Signup preflight exposed a real profile form schema. No values were entered and no form was submitted.",
    sensitive: false,
  };
}

export function createSignupSuitabilityObservationStep({
  preflight,
  profile,
  runId,
  startedAt,
  sequence,
}: {
  preflight: SignupPreflightResult;
  profile: BrokerScriptProfile;
  runId: string;
  startedAt: string;
  sequence: number;
}): FlowStep | undefined {
  const suitabilityHint = profile.deepFlowHints.find((hint) => hint.stage === "suitability");
  if (
    preflight.status !== "reached"
    || !hasSuitabilityFormSignals(preflight.labels)
    || !hasSuitabilityContext(preflight, suitabilityHint)
  ) {
    return undefined;
  }

  const detectedLabels = [
    "deep-flow-stage:suitability",
    `broker-stage:${profile.brokerId}:suitability`,
    ...(suitabilityHint ? [`deep-flow-hint:${suitabilityHint.id}`] : []),
    "suitability-form-observed:signup-preflight",
    ...preflight.labels.filter((label) => !label.startsWith("signup-preflight")),
  ];

  return {
    id: `${runId}-step-${sequence}`,
    runId,
    stage: "suitability",
    url: preflight.url,
    status: "passed",
    startedAt,
    endedAt: startedAt,
    detectedLabels: [...new Set(detectedLabels)],
    notes: "Signup preflight exposed a real suitability questionnaire schema. No values were entered and no form was submitted.",
    sensitive: false,
  };
}

export function createSignupCheckpointObservationStep({
  preflight,
  profile,
  stage,
  runId,
  startedAt,
  sequence,
}: {
  preflight: SignupPreflightResult;
  profile: BrokerScriptProfile;
  stage: "kyc" | "poa" | "deposit-gate";
  runId: string;
  startedAt: string;
  sequence: number;
}): FlowStep | undefined {
  const stageHint = profile.deepFlowHints.find((hint) => hint.stage === stage);
  if (!hasCheckpointContext(preflight, stage, stageHint)) {
    return undefined;
  }

  const sensitive = stage === "kyc" || stage === "poa";
  const detectedLabels = [
    `deep-flow-stage:${stage}`,
    `broker-stage:${profile.brokerId}:${stage}`,
    ...(stageHint ? [`deep-flow-hint:${stageHint.id}`] : []),
    `${stage}${sensitive ? "-checkpoint" : ""}-observed:signup-preflight`,
    ...preflight.labels.filter((label) => !label.startsWith("signup-preflight")),
  ];

  return {
    id: `${runId}-step-${sequence}`,
    runId,
    stage,
    url: preflight.url,
    status: sensitive ? "paused" : "passed",
    startedAt,
    endedAt: startedAt,
    detectedLabels: [...new Set(detectedLabels)],
    notes: sensitive
      ? `${stage.toUpperCase()} checkpoint requirements observed from signup preflight. Runner stopped for authorized human handling; no values were entered and no form was submitted.`
      : "Deposit gate state observed from signup preflight. No payment or funding action was attempted.",
    sensitive,
  };
}

export function createSignupPreflightObservationSteps({
  preflight,
  profile,
  runId,
  startedAt,
  startingSequence,
}: {
  preflight: SignupPreflightResult;
  profile: BrokerScriptProfile;
  runId: string;
  startedAt: string;
  startingSequence: number;
}) {
  const steps: FlowStep[] = [];
  const append = (step: FlowStep | undefined) => {
    if (step) {
      steps.push(step);
    }
  };

  append(createSignupProfileObservationStep({
    preflight,
    profile,
    runId,
    startedAt,
    sequence: startingSequence + steps.length,
  }));
  append(createSignupSuitabilityObservationStep({
    preflight,
    profile,
    runId,
    startedAt,
    sequence: startingSequence + steps.length,
  }));
  for (const stage of ["kyc", "poa", "deposit-gate"] as const) {
    append(createSignupCheckpointObservationStep({
      preflight,
      profile,
      stage,
      runId,
      startedAt,
      sequence: startingSequence + steps.length,
    }));
  }

  return steps;
}

export function signupObservationArtifactFileBaseName(step: Pick<FlowStep, "stage" | "detectedLabels">) {
  if (!step.detectedLabels.some((label) => label.endsWith("-observed:signup-preflight"))) {
    return undefined;
  }
  if (step.stage === "profile" || step.stage === "suitability" || step.stage === "kyc" || step.stage === "poa" || step.stage === "deposit-gate") {
    return `${step.stage}-preflight`;
  }
  return undefined;
}

function hasProfileFormSignals(labels: string[]) {
  const profileFieldCount = labels.filter((label) => {
    const field = label.replace(/^(required-field|optional-field):/, "");
    return label !== field && profileFieldSignals.has(field);
  }).length;
  const hasAccountType = labels.some((label) => label.startsWith("account-type:"));
  return profileFieldCount >= 2 || (profileFieldCount >= 1 && hasAccountType);
}

function hasSuitabilityFormSignals(labels: string[]) {
  return labels.filter((label) => label.startsWith("suitability-question:")).length >= 2;
}

function hasSuitabilityContext(preflight: SignupPreflightResult, hint: BrokerScriptProfile["deepFlowHints"][number] | undefined) {
  const normalizedUrl = preflight.url.toLowerCase();
  const matchesProfileUrlHint = hint?.urlIncludes.some((urlPart) => {
    const normalizedHint = urlPart.toLowerCase();
    return /questionnaire|suitability|appropriateness|assessment|experience/.test(normalizedHint)
      && normalizedUrl.includes(normalizedHint);
  });
  if (matchesProfileUrlHint) {
    return true;
  }
  return /\b(questionnaire|appropriateness|suitability|assessment)\b/i.test(preflight.title);
}

function hasCheckpointContext(
  preflight: SignupPreflightResult,
  stage: "kyc" | "poa" | "deposit-gate",
  hint: BrokerScriptProfile["deepFlowHints"][number] | undefined,
) {
  if (stage === "kyc" || stage === "poa") {
    return preflight.status === "blocked" && preflight.blockedReason === stage;
  }

  if (preflight.status !== "reached" || !preflight.labels.some((label) => label.startsWith("deposit-gate:"))) {
    return false;
  }
  const normalizedUrl = preflight.url.toLowerCase();
  const matchesProfileUrlHint = hint?.urlIncludes.some((urlPart) => {
    const normalizedHint = urlPart.toLowerCase();
    return /deposit|funding|payment/.test(normalizedHint) && normalizedUrl.includes(normalizedHint);
  });
  return Boolean(matchesProfileUrlHint) || /\b(deposit|funding|payment)\b/i.test(preflight.title);
}

const profileFieldSignals = new Set([
  "first name",
  "last name",
  "date of birth",
  "country",
  "country of residence",
  "phone number",
  "gender",
  "residential address",
  "tax residency",
]);

function labelsForObservation(observation: LiveProbeObservation) {
  return [
    `probe-confidence:${observation.confidence}`,
    `maintenance:${observation.maintenanceStatus}`,
    `candidate-count:${observation.candidateCount}`,
  ];
}

function recommendationsForObservation(input: {
  blockedReason?: HumanTask["reason"];
  selected?: RankedSignupCandidate;
  candidateCount: number;
}) {
  if (input.blockedReason) {
    return [`Paused at ${input.blockedReason}; continue only through authorized human assistance.`];
  }
  if (input.selected?.matchedBy === "profile") {
    const samePage = !input.selected.href || input.selected.href === "#" || /^javascript:/i.test(input.selected.href);
    return [
      samePage
        ? "Broker-specific signup profile is healthy; continue from the same page because the entry is button-driven."
        : "Broker-specific signup profile is healthy.",
    ];
  }
  if (input.selected?.matchedBy === "generic") {
    return [
      "Add or update a broker-specific onboarding hint from the selected generic signup candidate.",
      "Review captured HTML before promoting this broker to deeper assisted automation.",
    ];
  }
  if (input.candidateCount === 0) {
    return ["No clickable signup candidates were visible; inspect page load, region gating, or script-blocked navigation."];
  }
  return ["Clickable candidates were found, but none matched signup hints; add broker-specific text or href patterns."];
}

async function capturePageArtifacts(input: {
  page: Page;
  runId: string;
  runArtifactDir: string;
  step: FlowStep;
  fileBaseName: string;
  labels: string[];
  artifacts: Artifact[];
}) {
  await fs.mkdir(input.runArtifactDir, { recursive: true });
  const screenshotPath = path.join(input.runArtifactDir, `${input.fileBaseName}.png`);
  await input.page.screenshot({ path: screenshotPath, fullPage: false }).catch(() => undefined);
  const storedScreenshotUri = await storeArtifactFile(screenshotPath, {
    runId: input.runId,
    fileName: `${input.fileBaseName}.png`,
  }).catch(() => undefined);
  if (storedScreenshotUri) {
    input.artifacts.push(
      createArtifactPolicy({
        runId: input.runId,
        stepId: input.step.id,
        kind: "screenshot",
        stage: input.step.stage,
        url: input.step.url,
        requestedUri: storedScreenshotUri,
        labels: input.labels,
      }),
    );
  }

  const htmlPath = path.join(input.runArtifactDir, `${input.fileBaseName}.html`);
  await fs.writeFile(htmlPath, await input.page.content(), "utf8").catch(() => undefined);
  const storedHtmlUri = await storeArtifactFile(htmlPath, {
    runId: input.runId,
    fileName: `${input.fileBaseName}.html`,
  }).catch(() => undefined);
  if (storedHtmlUri) {
    input.artifacts.push({
      id: `artifact-${input.step.id}-${input.fileBaseName}-html-snapshot`,
      runId: input.runId,
      stepId: input.step.id,
      kind: "html-snapshot",
      privacy: "non-sensitive",
      uri: storedHtmlUri,
      createdAt: new Date().toISOString(),
      retentionDays: 30,
    });
  }
}

function instructionsForSignupPreflight(baseInstructions: string, preflight: SignupPreflightResult) {
  if (preflight.blockedReason) {
    return `${baseInstructions} The signup preflight stopped at ${preflight.blockedReason}; complete only the authorized human checkpoint and do not use bypass or solving services.`;
  }
  if (preflight.status === "navigation-failed") {
    return `${baseInstructions} The signup URL failed during preflight; review the URL, captured context, and broker-specific profile before continuing.`;
  }
  return `${baseInstructions} Signup preflight reached the entry page; continue manually and stop at defensive verification, email, MFA, KYC, POA, or liveness checkpoints.`;
}

function buildAssistedObservationGuidance(profile: BrokerScriptProfile) {
  const template = getAssistedObservationTemplate({
    brokerId: profile.brokerId,
    brokerName: profile.name,
  });
  const stages = template.stages
    .filter((stage) => stage.stage !== "signup" && stage.stage !== "email-verification")
    .map((stage) => {
      const hints = stage.stage === "kyc" || stage.stage === "poa"
        ? stage.documentHints
        : stage.requiredFieldHints;
      return `${stageTitle(stage.stage)}: ${hints.join(", ")}`;
    });
  return `Observation plan: ${stages.join(" | ")}. ${template.safetyNotes.join(" ")}`;
}

function stageTitle(stage: string) {
  if (stage === "kyc" || stage === "poa") {
    return stage.toUpperCase();
  }
  if (stage === "suitability") {
    return "Suit";
  }
  if (stage === "deposit-gate") {
    return "Deposit";
  }
  return stage.toUpperCase() === stage ? stage : stage[0].toUpperCase() + stage.slice(1);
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
