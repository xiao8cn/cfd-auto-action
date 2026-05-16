import type { BestBrokersSnapshot, BrokerTarget } from "@/lib/types";

export const BESTBROKERS_SOURCE_URL = "https://www.bestbrokers.com/cfd-brokers/";
export const BESTBROKERS_REVIEW_BASE_URL = "https://www.bestbrokers.com/";
export const DEFAULT_TOP_N = 20;

const allBrokersSeed = [
  "ActivTrades",
  "Admiral Markets",
  "AvaTrade",
  "Axi",
  "BlackBull Markets",
  "Blueberry Markets",
  "Capital.com",
  "CMC Markets",
  "Eightcap",
  "eToro",
  "FP Markets",
  "FP Trading",
  "Fusion Markets",
  "FxPro",
  "FXTM",
  "Global Prime",
  "GO Markets",
  "HF Markets (HFM)",
  "IC Markets",
  "IG",
  "MultiBank Group",
  "Oanda",
  "Pepperstone",
  "Plus500",
  "Plus500 US",
  "Swissquote",
  "TMGM",
  "Vantage Markets",
  "XM",
  "XTB",
];

const knownOfficialUrls: Record<string, string> = {
  ActivTrades: "https://www.activtrades.com/",
  "Admiral Markets": "https://admiralmarkets.com/",
  AvaTrade: "https://www.avatrade.com/",
  Axi: "https://www.axi.com/",
  "BlackBull Markets": "https://blackbull.com/",
  "Blueberry Markets": "https://blueberrymarkets.com/",
  "Capital.com": "https://capital.com/",
  "CMC Markets": "https://www.cmcmarkets.com/",
  Eightcap: "https://www.eightcap.com/",
  eToro: "https://www.etoro.com/",
  "FP Markets": "https://www.fpmarkets.com/",
  "FP Trading": "https://www.fptrading.com/",
  "Fusion Markets": "https://fusionmarkets.com/",
  FxPro: "https://www.fxpro.com/",
  FXTM: "https://www.forextime.com/",
  "Global Prime": "https://www.globalprime.com/",
  "GO Markets": "https://www.gomarkets.com/",
  "HF Markets (HFM)": "https://www.hfm.com/",
  "IC Markets": "https://www.icmarkets.com/",
  IG: "https://www.ig.com/",
  "MultiBank Group": "https://multibankfx.com/",
  Oanda: "https://www.oanda.com/",
  Pepperstone: "https://pepperstone.com/",
  Plus500: "https://www.plus500.com/",
  "Plus500 US": "https://us.plus500.com/",
  Swissquote: "https://www.swissquote.com/",
  TMGM: "https://www.tmgm.com/",
  "Vantage Markets": "https://www.vantagemarkets.com/",
  XM: "https://www.xm.com/",
  XTB: "https://www.xtb.com/",
};

const knownReviewSlugs: Record<string, string> = {
  "HF Markets (HFM)": "hf-markets-hfm",
  "Vantage Markets": "vantage",
};

export function slugifyBrokerName(name: string) {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function normalizeUrl(rawUrl: string) {
  const url = new URL(rawUrl);
  url.hash = "";
  url.search = "";
  if (url.pathname !== "/") {
    url.pathname = url.pathname.replace(/\/+$/, "");
  }
  return url.toString();
}

export function buildTarget(name: string, rank: number, capturedAt: string): BrokerTarget {
  const slug = knownReviewSlugs[name] ?? slugifyBrokerName(name);
  return {
    id: slugifyBrokerName(name),
    name,
    canonicalUrl: normalizeUrl(knownOfficialUrls[name] ?? `https://${slug}.com/`),
    bestBrokersReviewUrl: `${BESTBROKERS_REVIEW_BASE_URL}${slug}/`,
    bestBrokersRank: rank,
    jurisdictions: [],
    enabled: rank <= DEFAULT_TOP_N,
    scriptProfile: "generic-onboarding-v1",
    riskNotes: "Uses BestBrokers as source; official URL and jurisdiction should be analyst-confirmed before live runs.",
    source: "bestbrokers",
    sourceCapturedAt: capturedAt,
  };
}

export function extractBrokerNamesFromBestBrokersHtml(html: string) {
  const allBrokersBlock = html.match(/All Brokers[\s\S]*?(?:Brokers|Trading Guides)/i)?.[0] ?? html;
  const names = allBrokersSeed.filter((name) => new RegExp(escapeRegExp(name), "i").test(allBrokersBlock));
  return names.length > 0 ? names : allBrokersSeed;
}

export function createBestBrokersSnapshot(options?: {
  html?: string;
  capturedAt?: string;
  topN?: number;
  sourceStatus?: BestBrokersSnapshot["sourceStatus"];
}) {
  const capturedAt = options?.capturedAt ?? new Date().toISOString();
  const topN = options?.topN ?? DEFAULT_TOP_N;
  const brokerNames = options?.html ? extractBrokerNamesFromBestBrokersHtml(options.html) : allBrokersSeed;
  const targets = brokerNames.slice(0, topN).map((name, index) => buildTarget(name, index + 1, capturedAt));

  return {
    id: `bestbrokers-${capturedAt}`,
    capturedAt,
    sourceUrl: BESTBROKERS_SOURCE_URL,
    topN,
    brokerCount: brokerNames.length,
    targets,
    sourceStatus: options?.sourceStatus ?? (options?.html ? "live" : "fallback-seed"),
    notes:
      "BestBrokers is a ranking and broker-information source. The automation target pool is derived from its Top N broker list.",
  } satisfies BestBrokersSnapshot;
}

export async function fetchBestBrokersSnapshot(topN = DEFAULT_TOP_N) {
  try {
    const response = await fetch(BESTBROKERS_SOURCE_URL, {
      next: { revalidate: 3600 },
      headers: {
        "user-agent": "OtacationResearchBot/0.1 (+local internal workflow)",
      },
    });

    if (!response.ok) {
      throw new Error(`BestBrokers returned ${response.status}`);
    }

    return createBestBrokersSnapshot({
      html: await response.text(),
      topN,
      sourceStatus: "live",
    });
  } catch {
    return createBestBrokersSnapshot({
      topN,
      sourceStatus: "fallback-seed",
    });
  }
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
