import { expect, test } from "@playwright/test";

test("shows the launch-critical intent builder, wallet, and signing states", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Blink Intent Router" })).toBeVisible();
  await expect(page.getByRole("button", { name: /select wallet/i })).toBeVisible();
  await expect(page.getByText("Intent ready for wallet preview")).toBeVisible();
  await expect(page.getByText("fresh")).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit signed transaction" })).toBeDisabled();

  await page.getByRole("button", { name: "Build transaction" }).click();
  await expect(page.getByText("Connect Phantom or Solflare before building the wallet preview.")).toBeVisible();

  await page.getByLabel("Output").selectOption("SOL");
  await expect(page.getByText("Input and output tokens must be different.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Build transaction" })).toBeDisabled();
});

test("keeps the workflow usable on mobile", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Compile a shareable execution link" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Wallet-visible route facts" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Build and sign the same transaction returned by the Blink" })).toBeVisible();
});
