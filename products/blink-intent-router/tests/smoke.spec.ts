import { expect, test } from "@playwright/test";

test("shows the launch-critical intent builder, wallet, and signing states", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Blink Intent Router" })).toBeVisible();
  await expect(page.getByRole("button", { name: /select wallet/i })).toBeVisible();
  await expect(page.getByText("Turn every Solana intent into a wallet-verifiable execution link.")).toBeVisible();

  await page.getByRole("button", { name: /blinks/i }).click();
  await expect(page.getByRole("button", { name: "Sign intent" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Submit signed transaction" })).toBeDisabled();

  await page.getByRole("button", { name: "Build transaction" }).click();
  await expect(page.getByText("Connect Phantom or Solflare before building the wallet preview.")).toBeVisible();

  await page.getByRole("button", { name: "Console", exact: true }).click();
  await page.getByLabel("Output").selectOption("SOL");
  await expect(page.getByText("Input and output tokens must be different.")).toBeVisible();
});

test("keeps the workflow usable on mobile", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: /Turn every Solana intent/i })).toBeVisible();
  await page.getByRole("button", { name: "Console", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Build a constrained route" })).toBeVisible();
  await page.getByRole("button", { name: "Blinks", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Shareable Action endpoint" })).toBeVisible();
});
