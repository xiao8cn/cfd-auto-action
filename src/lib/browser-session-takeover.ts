import fs from "node:fs/promises";
import type { Browser, BrowserContext, Page } from "playwright";
import type {
  BrowserSession,
  BrowserSessionCloseResult,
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
};

const activeTakeovers = new Map<string, ActiveTakeover>();

export async function prepareBrowserSessionOpen(session: BrowserSession): Promise<BrowserSessionOpenResult> {
  await assertStorageStateExists(session);

  return {
    sessionId: session.id,
    mode: "prepare",
    status: "operator-active",
    handoffUrl: session.handoffUrl,
    storageStatePath: session.storageStatePath,
    auditMessage: `Browser handoff prepared for ${session.handoffUrl}. Operator must complete defensive checks manually.`,
  };
}

export async function openBrowserSessionWithPlaywright(
  session: BrowserSession,
  options: TakeoverOptions = {},
): Promise<BrowserSessionOpenResult> {
  await assertStorageStateExists(session);

  const { chromium } = await import("playwright");
  const headed = Boolean(options.headed);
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
    auditMessage: `Playwright takeover opened at ${page.url()}. Operator must complete defensive checks manually.`,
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
  options: { saveStorageState?: boolean } = {},
): Promise<BrowserSessionCloseResult> {
  const takeover = activeTakeovers.get(takeoverId);
  if (!takeover) {
    return {
      takeoverId,
      closed: false,
      status: "operator-active",
      storageStateSaved: false,
      auditMessage: `Playwright takeover ${takeoverId} is not active.`,
    };
  }

  const currentUrl = takeover.page.url();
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
    auditMessage: storageStateSaved
      ? `Playwright takeover ${takeoverId} closed at ${currentUrl}; storage state saved for resume.`
      : `Playwright takeover ${takeoverId} closed at ${currentUrl}; storage state was not updated.`,
  };
}

async function assertStorageStateExists(session: BrowserSession) {
  try {
    await fs.access(session.storageStatePath);
  } catch {
    throw new Error(`Storage state not found for browser session ${session.id}: ${session.storageStatePath}`);
  }
}
