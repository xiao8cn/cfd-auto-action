import { expect, test } from "@playwright/test";

test("dashboard exposes BestBrokers source and broker automation matrix", async ({ page, context }) => {
  await context.addCookies([{ name: "locale", value: "en", domain: "127.0.0.1", path: "/" }]);
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Broker KYC Flow Automation Results Portal" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "BestBrokers Monitor" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Broker Matrix" })).toBeVisible();
  await expect(page.locator("#source").getByText("ActivTrades", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Safety policy")).toBeVisible();
});
