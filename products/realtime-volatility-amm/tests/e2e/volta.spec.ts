import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "solana", {
      configurable: true,
      value: {
        connect: async () => ({
          publicKey: {
            toBase58: () => "Volta111111111111111111111111111111111111",
          },
        }),
        disconnect: async () => undefined,
      },
    });
  });
});

test("renders the quote desk and reserves a wallet-backed quote", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Volta" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reserve quote" })).toBeDisabled();

  await page.getByRole("button", { name: "Connect wallet" }).click();
  await expect(page.getByRole("button", { name: "Volt...1111" })).toBeVisible();

  await page.getByRole("button", { name: "Reserve quote" }).click();
  await expect(page.getByText("Quote reserved locally. Submit the matching Anchor instruction after devnet deploy.")).toBeVisible();

  await page.getByRole("button", { name: "Settle option" }).click();
  await expect(page.getByText("Settlement preview applied locally. On-chain settlement requires a deployed devnet program.")).toBeVisible();
});

test("pauses trading when the oracle state is stale", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Stale oracle" }).click();

  await expect(page.getByText("Trading paused")).toBeVisible();
  await expect(page.getByText("Oracle update is stale.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reserve quote" })).toBeDisabled();
});
