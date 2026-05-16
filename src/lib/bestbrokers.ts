import { getBrokerScriptProfile } from "@/lib/broker-script-profiles";
import type { BestBrokersSnapshot, BrokerSourceAttributes, BrokerTarget } from "@/lib/types";

export const BESTBROKERS_SOURCE_URL = "https://www.bestbrokers.com/cfd-brokers/";
export const BESTBROKERS_REVIEW_BASE_URL = "https://www.bestbrokers.com/";

const cfdBrokersSeed = [
  "Fusion Markets",
  "FP Markets",
  "BlackBull Markets",
  "Pepperstone",
  "Global Prime",
  "XM",
  "eToro",
  "AvaTrade",
  "ActivTrades",
  "Axi",
  "Plus500",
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

const knownRegulators: Record<string, string[]> = {
  "Fusion Markets": ["VFSC", "ASIC", "FSA Seychelles"],
  "FP Markets": ["CySEC", "ASIC", "FSA Seychelles", "FSCA", "SCB", "FSC Mauritius", "CMA"],
  "BlackBull Markets": ["FMA New Zealand", "FSA Seychelles"],
  Pepperstone: ["CySEC", "ASIC", "DFSA", "BaFin", "FCA", "CMA", "FSA Seychelles"],
  "Global Prime": ["ASIC", "VFSC"],
  XM: ["CySEC", "IFSC", "ASIC", "FSCA", "FSC Mauritius", "FSA Seychelles", "DFSA"],
  eToro: ["ASIC", "FCA", "DFSA", "AMF", "CySEC", "SEC", "FSRA", "GFSC", "MFSA", "FINRA", "FSA Seychelles"],
  AvaTrade: ["ASIC", "FCA", "FRSA", "ISA", "FSCA", "FSA Japan", "CySEC", "CBI", "FSC BVI"],
  ActivTrades: ["FCA", "FSC", "SCB", "CVM", "CMVM"],
  Axi: ["ASIC", "FCA", "CySEC", "FMA New Zealand", "FSCA", "FSA St. Vincent", "DFSA"],
  Plus500: ["FCA", "CySEC", "ASIC", "FMA New Zealand", "FSCA", "MAS", "FSA Seychelles", "ISA", "EFSA", "DFSA", "JFSA", "SCB", "CFTC"],
};

const knownReviewSlugs: Record<string, string> = {
  "HF Markets (HFM)": "hf-markets-hfm",
  Plus500: "reviews/plus500",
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

export type CfdBrokerListing = {
  name: string;
  rank: number;
  sourceAttributes: BrokerSourceAttributes;
};

export function buildTarget(
  name: string,
  rank: number,
  capturedAt: string,
  sourceAttributes: BrokerSourceAttributes = {},
): BrokerTarget {
  const slug = knownReviewSlugs[name] ?? slugifyBrokerName(name);
  const brokerId = slugifyBrokerName(name);
  const regulators = sourceAttributes.regulators && sourceAttributes.regulators.length > 0
    ? sourceAttributes.regulators
    : knownRegulators[name] ?? [];
  return {
    id: brokerId,
    name,
    canonicalUrl: normalizeUrl(knownOfficialUrls[name] ?? `https://${slug}.com/`),
    bestBrokersReviewUrl: `${BESTBROKERS_REVIEW_BASE_URL}${slug}/`,
    bestBrokersRank: rank,
    jurisdictions: regulators,
    enabled: true,
    scriptProfile: getBrokerScriptProfile(brokerId).id,
    auditStatus: "pending",
    auditNotes: "Official URL, CFD license/regulator, and target entity require analyst confirmation before live automation.",
    sourceAttributes: {
      ...sourceAttributes,
      regulators,
    },
    riskNotes: "Uses the BestBrokers CFD brokers page as source; official URL and CFD license/regulator details should be analyst-confirmed before live runs.",
    source: "bestbrokers",
    sourceCapturedAt: capturedAt,
  };
}

export function extractBrokerNamesFromBestBrokersHtml(html: string) {
  return extractCfdBrokerListingsFromBestBrokersHtml(html).map((listing) => listing.name);
}

export function extractCfdBrokerListingsFromBestBrokersHtml(html: string): CfdBrokerListing[] {
  const text = htmlToSearchableText(html);
  const topRecommendationListings = extractTopRecommendationListings(text);
  const cfdBrokersBlock =
    text.match(/Best CFD Brokers[\s\S]*?(?:Comparing the number of tradable FX pairs|Comprehensive Comparison|The BestBrokers Approach)/i)?.[0] ??
    text;

  const detailListings = cfdBrokersSeed
    .map((name) => {
      const brokerMatch = cfdBrokersBlock.match(new RegExp(`(?:^|\\n)\\s*(\\d+)\\.\\s*${escapeRegExp(name)}\\s*(?:\\n|$)`, "i"));
      if (!brokerMatch || brokerMatch.index === undefined) {
        return undefined;
      }

      const rank = Number(brokerMatch[1]);
      const currentStart = brokerMatch.index;
      const nextRankMatch = cfdBrokersBlock.slice(currentStart + brokerMatch[0].length).match(/\n\s*\d+\.\s+[A-Z][^\n]+\n/);
      const currentEnd = nextRankMatch?.index === undefined
        ? cfdBrokersBlock.length
        : currentStart + brokerMatch[0].length + nextRankMatch.index;
      const section = cfdBrokersBlock.slice(currentStart, currentEnd);

      return {
        name,
        rank,
        sourceAttributes: extractSourceAttributes(section, name),
      } satisfies CfdBrokerListing;
    })
    .filter((listing): listing is CfdBrokerListing => Boolean(listing))
    .sort((a, b) => a.rank - b.rank);

  const seedListings = cfdBrokersSeed.map((name, index) => ({
    name,
    rank: index + 1,
    sourceAttributes: {
      regulators: knownRegulators[name] ?? [],
    },
  }));
  if (detailListings.length > 0) {
    return mergeBrokerListings(
      mergeBrokerListings(detailListings, topRecommendationListings),
      seedListings,
    );
  }

  if (topRecommendationListings.length > 0) {
    return mergeBrokerListings(topRecommendationListings, seedListings);
  }

  const namesInBlock = cfdBrokersSeed.filter((name) => new RegExp(escapeRegExp(name), "i").test(cfdBrokersBlock));
  if (namesInBlock.length > 0) {
    return namesInBlock.map((name, index) => ({
      name,
      rank: index + 1,
      sourceAttributes: {
        regulators: knownRegulators[name] ?? [],
      },
    }));
  }

  return cfdBrokersSeed.map((name, index) => ({
    name,
    rank: index + 1,
    sourceAttributes: {
      regulators: knownRegulators[name] ?? [],
    },
  }));
}

function extractTopRecommendationListings(text: string): CfdBrokerListing[] {
  const topBlock =
    text.match(/Best CFD Trading Brokers[\s\S]*?(?:The BestBrokers\.com team|Best CFD Brokers)/i)?.[0] ??
    "";

  if (!topBlock) {
    return [];
  }

  const listings: CfdBrokerListing[] = [];
  for (const name of cfdBrokersSeed) {
    const match = topBlock.match(
      new RegExp(`(?:^|\\n|\\s)(\\d+)\\s+${escapeRegExp(name)}\\s+Rating:\\s*([0-9.]+)`, "i"),
    );
    if (!match) {
      continue;
    }

    listings.push({
      name,
      rank: Number(match[1]),
      sourceAttributes: {
        regulators: knownRegulators[name] ?? [],
        trustPilotRating: match[2],
      },
    });
  }

  return listings.sort((a, b) => a.rank - b.rank);
}

function mergeBrokerListings(primary: CfdBrokerListing[], secondary: CfdBrokerListing[]) {
  const seen = new Set(primary.map((listing) => listing.name.toLowerCase()));
  const merged = [...primary];

  for (const listing of secondary) {
    if (seen.has(listing.name.toLowerCase())) {
      continue;
    }

    const nextRank = Math.max(0, ...merged.map((item) => item.rank)) + 1;
    merged.push({
      ...listing,
      rank: nextRank,
    });
    seen.add(listing.name.toLowerCase());
  }

  return merged;
}

export function createBestBrokersSnapshot(options?: {
  html?: string;
  capturedAt?: string;
  targetLimit?: number;
  sourceStatus?: BestBrokersSnapshot["sourceStatus"];
}) {
  const capturedAt = options?.capturedAt ?? new Date().toISOString();
  const listings = options?.html
    ? extractCfdBrokerListingsFromBestBrokersHtml(options.html)
    : extractCfdBrokerListingsFromBestBrokersHtml("");
  const targetListings = options?.targetLimit ? listings.slice(0, options.targetLimit) : listings;
  const targets = targetListings.map((listing, index) =>
    buildTarget(listing.name, listing.rank || index + 1, capturedAt, listing.sourceAttributes),
  );

  return {
    id: `bestbrokers-${capturedAt}`,
    capturedAt,
    sourceUrl: BESTBROKERS_SOURCE_URL,
    targetScope: "cfd-brokers",
    targetCount: targets.length,
    brokerCount: listings.length,
    targets,
    sourceStatus: options?.sourceStatus ?? (options?.html ? "live" : "fallback-seed"),
    notes:
      "BestBrokers CFD broker page is the ranking and broker-information source. The automation target pool is derived from its CFD broker list.",
  } satisfies BestBrokersSnapshot;
}

export async function fetchBestBrokersSnapshot(targetLimit?: number) {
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
      targetLimit,
      sourceStatus: "live",
    });
  } catch {
    return createBestBrokersSnapshot({
      targetLimit,
      sourceStatus: "fallback-seed",
    });
  }
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function htmlToSearchableText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#8211;|&ndash;/g, "-")
    .replace(/&#8212;|&mdash;/g, "-")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, "\"")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function extractSourceAttributes(section: string, name: string): BrokerSourceAttributes {
  const regulators = splitRegulators(
    extractField(section, /(?:Regulators?|Regulations)\s*\n([\s\S]*?)(?:\n(?:Risk Warning|CFDs are complex|[A-Z][^\n]+ is |[A-Z][^\n]+ has |[A-Z][^\n]+ offers |$))/i) ??
      knownRegulators[name]?.join(", "),
  );

  return {
    minDeposit: extractField(section, /Min Deposit\s*\n([\s\S]*?)(?:\n(?:Max(?:imum)? Leverage|Spreads? Start|Other Derivative|Country Restrictions|Regulators?))/i),
    maxLeverage: extractField(section, /Max(?:imum)? Leverage\s*\n([\s\S]*?)(?:\n(?:Spreads? Start|Other Derivative|Country Restrictions|Regulators?))/i),
    spreadsFrom: extractField(section, /Spreads? Start(?:ing)?(?: From| from)?\s*\n([\s\S]*?)(?:\n(?:Other Derivative|Country Restrictions|Regulators?))/i),
    otherDerivativeProducts: extractField(section, /Other Derivative Products\s*\n([\s\S]*?)(?:\n(?:Country Restrictions|Regulators?))/i),
    countryRestrictions: extractField(section, /Country Restrictions\s*\n([\s\S]*?)(?:\n(?:Regulators?|Regulations))/i),
    regulators,
  };
}

function extractField(section: string, pattern: RegExp) {
  const value = section.match(pattern)?.[1]
    ?.split("\n")
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return value || undefined;
}

function splitRegulators(value?: string) {
  if (!value) {
    return [];
  }

  return value
    .split(/,\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}
