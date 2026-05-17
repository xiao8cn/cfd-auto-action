import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BusinessDiffEvidenceLinks } from "@/components/business-diff-evidence-links";

describe("BusinessDiffEvidenceLinks", () => {
  it("renders one artifact link for each business diff evidence artifact", () => {
    const markup = renderToStaticMarkup(
      React.createElement(BusinessDiffEvidenceLinks, {
        diff: {
          evidenceArtifactIds: ["artifact-step-1-screenshot", "artifact-step-1-html-snapshot"],
        },
        label: "Open evidence artifact",
      }),
    );

    expect(markup).toContain('href="/api/artifacts/artifact-step-1-screenshot"');
    expect(markup).toContain('href="/api/artifacts/artifact-step-1-html-snapshot"');
    expect(markup.match(/Open evidence artifact/g)).toHaveLength(2);
  });

  it("renders nothing when a business diff has no evidence artifacts", () => {
    expect(renderToStaticMarkup(
      React.createElement(BusinessDiffEvidenceLinks, {
        diff: { evidenceArtifactIds: [] },
        label: "Open evidence artifact",
      }),
    )).toBe("");
  });
});
