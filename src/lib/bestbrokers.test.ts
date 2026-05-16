import { describe, expect, it } from "vitest";
import {
  createBestBrokersSnapshot,
  extractBrokerNamesFromBestBrokersHtml,
  extractCfdBrokerListingsFromBestBrokersHtml,
  normalizeUrl,
  slugifyBrokerName,
} from "@/lib/bestbrokers";

describe("BestBrokers source parsing", () => {
  it("extracts the broker target pool from the CFD brokers block", () => {
    const html = `
      <h2>Best CFD Brokers</h2>
      <a>Fusion Markets</a><a>FP Markets</a><a>BlackBull Markets</a>
      <a>Pepperstone</a><a>Global Prime</a><a>XM</a><a>eToro</a>
      <h2>Comprehensive Comparison</h2>
    `;

    expect(extractBrokerNamesFromBestBrokersHtml(html)).toEqual([
      "Fusion Markets",
      "FP Markets",
      "BlackBull Markets",
      "Pepperstone",
      "Global Prime",
      "XM",
      "eToro",
    ]);
  });

  it("keeps Plus500 from the CFD page top recommendation strip in the target pool", () => {
    const html = `
      <h1>Best CFD Trading Brokers in May 2026</h1>
      <a>7 Plus500 Rating: 4.2 ⭐ 80% of retail CFD accounts lose money</a>
      <h2>Best CFD Brokers</h2>
      1. Fusion Markets
      Min Deposit
      $0
      Regulators
      ASIC (Australia)
      Risk Warning: CFDs are complex.
      <h2>Comprehensive Comparison</h2>
    `;

    expect(extractBrokerNamesFromBestBrokersHtml(html)).toContain("Plus500");
  });

  it("creates a CFD broker source snapshot without treating BestBrokers as an automation target", () => {
    const snapshot = createBestBrokersSnapshot({
      capturedAt: "2026-05-16T00:00:00.000Z",
    });

    expect(snapshot.targets).toHaveLength(11);
    expect(snapshot.targetScope).toBe("cfd-brokers");
    expect(snapshot.targets[0]).toMatchObject({
      name: "Fusion Markets",
      bestBrokersRank: 1,
      jurisdictions: ["VFSC", "ASIC", "FSA Seychelles"],
      source: "bestbrokers",
    });
    expect(snapshot.targets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "Plus500",
          canonicalUrl: "https://www.plus500.com/",
          scriptProfile: "plus500-cfd-onboarding-v1",
          source: "bestbrokers",
        }),
      ]),
    );
    expect(snapshot.targets.map((target) => target.scriptProfile)).not.toContain("generic-onboarding-v1");
    expect(snapshot.targets.some((target) => target.name === "BestBrokers")).toBe(false);
  });

  it("parses CFD source attributes when the BestBrokers section includes labels", () => {
    const listings = extractCfdBrokerListingsFromBestBrokersHtml(`
      <h2>Best CFD Brokers</h2>
      1. Fusion Markets
      Min Deposit
      $0
      Max Leverage
      1:30 for Australia, 1:500 for professionals
      Spreads Starting from
      0.00 pips for Zero Accounts
      Other Derivative Products
      CFDs only
      Country Restrictions
      New Zealand, the USA
      Regulators
      VFSC (Vanuatu), ASIC (Australia), FSA (Seychelles)
      Risk Warning: CFDs are complex.
      2. FP Markets
      <h2>Comprehensive Comparison</h2>
    `);

    expect(listings[0]).toMatchObject({
      name: "Fusion Markets",
      rank: 1,
      sourceAttributes: {
        minDeposit: "$0",
        maxLeverage: "1:30 for Australia, 1:500 for professionals",
        otherDerivativeProducts: "CFDs only",
        regulators: ["VFSC (Vanuatu)", "ASIC (Australia)", "FSA (Seychelles)"],
      },
    });
  });

  it("normalizes URLs and broker slugs", () => {
    expect(normalizeUrl("https://example.com/path/?utm_source=x#top")).toBe("https://example.com/path");
    expect(slugifyBrokerName("HF Markets (HFM)")).toBe("hf-markets");
  });
});
