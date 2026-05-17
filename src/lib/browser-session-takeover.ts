import fs from "node:fs/promises";
import type { Browser, BrowserContext, Page } from "playwright";
import { businessLabelsFromPageText, businessSnapshotFromLabels } from "@/lib/business-labels";
import { classifyBrokerDeepFlowObservation } from "@/lib/broker-deep-flow";
import { getBrokerScriptProfile } from "@/lib/broker-script-profiles";
import type {
  BrowserSession,
  BrowserSessionCloseResult,
  BrowserSessionObservationDraft,
  BrowserSessionOpenResult,
  BrowserSessionTakeoverStatusResult,
} from "@/lib/types";

type ActiveTakeover = {
  browser: Browser;
  context: BrowserContext;
  page: Page;
  openedAt: string;
};

type TakeoverOptions = {
  headed?: boolean;
  operator?: string;
  now?: Date;
};

const activeTakeovers = new Map<string, ActiveTakeover>();

export class BrowserSessionLifecycleError extends Error {
  reason: "expired" | "not-openable" | "missing-storage-state";
  statusCode: number;

  constructor(message: string, reason: BrowserSessionLifecycleError["reason"], statusCode: number) {
    super(message);
    this.name = "BrowserSessionLifecycleError";
    this.reason = reason;
    this.statusCode = statusCode;
  }
}

export async function prepareBrowserSessionOpen(
  session: BrowserSession,
  options: TakeoverOptions = {},
): Promise<BrowserSessionOpenResult> {
  assertBrowserSessionOpenable(session, options.now);
  await assertStorageStateExists(session);
  const operator = options.operator ?? "local-operator";

  return {
    sessionId: session.id,
    mode: "prepare",
    status: "operator-active",
    handoffUrl: session.handoffUrl,
    storageStatePath: session.storageStatePath,
    auditMessage: `Browser handoff prepared by ${operator} for ${session.handoffUrl}. Operator must complete defensive checks manually.`,
  };
}

export async function openBrowserSessionWithPlaywright(
  session: BrowserSession,
  options: TakeoverOptions = {},
): Promise<BrowserSessionOpenResult> {
  assertBrowserSessionOpenable(session, options.now);
  await assertStorageStateExists(session);

  const { chromium } = await import("playwright");
  const headed = Boolean(options.headed);
  const operator = options.operator ?? "local-operator";
  const browser = await chromium.launch({ headless: !headed });
  const context = await browser.newContext({
    storageState: session.storageStatePath,
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  await page.goto(session.handoffUrl, { waitUntil: "domcontentloaded", timeout: 45_000 }).catch(() => undefined);

  const takeoverId = `takeover-${session.id}-${Date.now()}`;
  activeTakeovers.set(takeoverId, {
    browser,
    context,
    page,
    openedAt: new Date().toISOString(),
  });

  return {
    sessionId: session.id,
    mode: "playwright",
    status: "operator-active",
    handoffUrl: session.handoffUrl,
    storageStatePath: session.storageStatePath,
    takeoverId,
    currentUrl: page.url(),
    headed,
    auditMessage: `Playwright takeover opened by ${operator} at ${page.url()}. Operator must complete defensive checks manually.`,
  };
}

export function getBrowserSessionTakeoverStatus(takeoverId: string): BrowserSessionTakeoverStatusResult {
  const takeover = activeTakeovers.get(takeoverId);
  if (!takeover) {
    return {
      takeoverId,
      active: false,
    };
  }

  return {
    takeoverId,
    active: true,
    openedAt: takeover.openedAt,
    currentUrl: takeover.page.url(),
  };
}

export async function closeBrowserSessionTakeover(
  takeoverId: string,
  session?: BrowserSession,
  options: { saveStorageState?: boolean; operator?: string } = {},
): Promise<BrowserSessionCloseResult> {
  const operator = options.operator ?? "local-operator";
  const takeover = activeTakeovers.get(takeoverId);
  if (!takeover) {
    return {
      takeoverId,
      closed: false,
      status: "operator-active",
      storageStateSaved: false,
      auditMessage: `Playwright takeover ${takeoverId} is not active for ${operator}.`,
    };
  }

  const currentUrl = takeover.page.url();
  const observationDraft = session
    ? await createTakeoverObservationDraft(takeover.page, session)
    : undefined;
  let storageStateSaved = false;
  if (session && options.saveStorageState !== false) {
    await takeover.context.storageState({ path: session.storageStatePath });
    storageStateSaved = true;
  }

  await takeover.context.close().catch(() => undefined);
  await takeover.browser.close().catch(() => undefined);
  activeTakeovers.delete(takeoverId);

  return {
    takeoverId,
    closed: true,
    status: "operator-active",
    currentUrl,
    storageStateSaved,
    observationDraft,
    auditMessage: storageStateSaved
      ? `Playwright takeover ${takeoverId} closed by ${operator} at ${currentUrl}; storage state saved for resume.`
      : `Playwright takeover ${takeoverId} closed by ${operator} at ${currentUrl}; storage state was not updated.`,
  };
}

export async function createTakeoverObservationDraft(
  page: Page,
  session: Pick<BrowserSession, "brokerId" | "brokerName">,
): Promise<BrowserSessionObservationDraft> {
  const currentUrl = page.url();
  const title = await page.title().catch(() => "");
  const bodyText = await page.locator("body").innerText({ timeout: 3_000 }).catch(() => "");
  const fieldHints = await extractFieldHints(page);
  const profile = getBrokerScriptProfile(session.brokerId);
  const deepObservation = classifyBrokerDeepFlowObservation(profile, {
    url: currentUrl,
    bodyText,
    fieldHints,
  });
  const labels = deepObservation.labels.length > 0
    ? deepObservation.labels
    : businessLabelsFromPageText({ bodyText, fieldHints });

  return {
    brokerId: session.brokerId,
    brokerName: session.brokerName,
    currentUrl,
    title: title || undefined,
    suggestedStage: deepObservation.stage,
    sensitivity: deepObservation.sensitive ? "redacted" : "non-sensitive",
    fieldHints,
    detectedLabels: labels,
    snapshotJson: businessSnapshotFromLabels(labels),
  };
}

function assertBrowserSessionOpenable(session: BrowserSession, now = new Date()) {
  if (isBrowserSessionExpired(session, now)) {
    throw new BrowserSessionLifecycleError(
      `Browser session ${session.id} expired at ${session.expiresAt}`,
      "expired",
      409,
    );
  }

  if (session.status === "completed" || session.status === "expired" || session.status === "failed") {
    throw new BrowserSessionLifecycleError(
      `Browser session ${session.id} is ${session.status} and cannot be opened`,
      "not-openable",
      409,
    );
  }
}

async function extractFieldHints(page: Page): Promise<string[]> {
  return page
    .locator("input, select, textarea")
    .evaluateAll((elements) => {
      if (elements.every((element) => typeof element === "string")) {
        return elements as string[];
      }

      const seen = new Set<string>();
      const hints: string[] = [];

      for (const element of elements) {
        const control = element as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
        const type = "type" in control ? control.type : "";
        if (/^(hidden|submit|button|reset)$/i.test(type)) {
          continue;
        }

        const explicitLabel = control.id
          ? Array.from(document.querySelectorAll("label")).find((label) => label.htmlFor === control.id)?.textContent
          : "";
        const wrapperLabel = control.closest("label")?.textContent ?? "";
        const candidate = [
          explicitLabel,
          wrapperLabel,
          control.getAttribute("aria-label"),
          control.getAttribute("placeholder"),
          control.getAttribute("name"),
          control.id,
        ].find((value) => value && value.trim().length > 1);

        const hint = candidate?.replace(/\s+/g, " ").trim();
        if (hint && !seen.has(hint.toLowerCase())) {
          seen.add(hint.toLowerCase());
          hints.push(hint);
        }
      }

      return hints.slice(0, 40);
    })
    .catch(() => []);
}

export function isBrowserSessionExpired(session: BrowserSession, now = new Date()) {
  const expiresAt = new Date(session.expiresAt);
  return Number.isFinite(expiresAt.getTime()) && expiresAt.getTime() <= now.getTime();
}

async function assertStorageStateExists(session: BrowserSession) {
  try {
    await fs.access(session.storageStatePath);
  } catch {
    throw new BrowserSessionLifecycleError(
      `Storage state not found for browser session ${session.id}: ${session.storageStatePath}`,
      "missing-storage-state",
      409,
    );
  }
}
