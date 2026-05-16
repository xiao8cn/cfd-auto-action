import { describe, expect, it } from "vitest";
import { GET } from "./route";

describe("health API", () => {
  it("returns a lightweight ok response for Playwright server reuse checks", async () => {
    const response = await GET(new Request("http://127.0.0.1/api/health"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ status: "ok" });
  });

  it("keeps deep checks opt-in", async () => {
    const response = await GET(new Request("http://127.0.0.1/api/health?deep=0"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ status: "ok" });
  });
});
