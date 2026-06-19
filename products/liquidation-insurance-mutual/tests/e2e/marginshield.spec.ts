import { expect, test } from "@playwright/test";

test("renders launch console with deployment-aware disabled states", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Liquidation-gap cover for Hyperliquid perp traders." })).toBeVisible();
  await expect(page.getByRole("button", { name: /Connect wallet|No injected wallet found/ })).toBeVisible();
  await expect(page.getByText("Awaiting testnet contract deployment")).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve premium" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Purchase policy" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Approve LP deposit" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Deposit USDC" })).toBeDisabled();
  await expect(page.getByText("Claims require deployed testnet addresses.")).toBeVisible();
  await expect(page.getByText("PolicyManager").locator("..")).toContainText("Not deployed");
});

test("updates quote and risk state from policy inputs", async ({ page }) => {
  await page.goto("/");

  await page.getByLabel("Liquidation trigger").fill("64000");

  await expect(page.getByText("Critical")).toBeVisible();
  await expect(page.getByText("Position is too close to liquidation for this policy.")).toBeVisible();
});
