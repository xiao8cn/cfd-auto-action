import { describe, expect, it } from "vitest";
import { createBestBrokersSnapshot, extractBrokerNamesFromBestBrokersHtml, normalizeUrl, slugifyBrokerName } from "@/lib/bestbrokers";

describe("BestBrokers source parsing", () => {
  it("extracts the broker target pool from the All Brokers block", () => {
    const html = `
      <h2>All Brokers</h2>
      <a>ActivTrades</a><a>Admiral Markets</a><a>AvaTrade</a><a>Axi</a>
      <a>BlackBull Markets</a><a>Blueberry Markets</a><a>Capital.com</a>
      <h2>Brokers</h2>
    `;

    expect(extractBrokerNamesFromBestBrokersHtml(html)).toEqual([
      "ActivTrades",
      "Admiral Markets",
      "AvaTrade",
      "Axi",
      "BlackBull Markets",
      "Blueberry Markets",
      "Capital.com",
    ]);
  });

  it("creates a Top 20 source snapshot without treating BestBrokers as an automation target", () => {
    const snapshot = createBestBrokersSnapshot({
      capturedAt: "2026-05-16T00:00:00.000Z",
      topN: 20,
    });

    expect(snapshot.targets).toHaveLength(20);
    expect(snapshot.targets[0]).toMatchObject({
      name: "ActivTrades",
      bestBrokersRank: 1,
      source: "bestbrokers",
    });
    expect(snapshot.targets.some((target) => target.name === "BestBrokers")).toBe(false);
  });

  it("normalizes URLs and broker slugs", () => {
    expect(normalizeUrl("https://example.com/path/?utm_source=x#top")).toBe("https://example.com/path");
    expect(slugifyBrokerName("HF Markets (HFM)")).toBe("hf-markets");
  });
});
