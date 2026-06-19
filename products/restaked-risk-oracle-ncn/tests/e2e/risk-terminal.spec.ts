import { expect, test } from "@playwright/test";

test("risk terminal exposes feed, policy, scenario, and wallet states", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Restaked risk oracle" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Select Wallet|Connect Wallet/ })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /SOL-USDC-DIVERGENCE/ }),
  ).toBeVisible();
  await expect(page.getByLabel("Authorized operators")).toBeVisible();
  await expect(page.getByLabel("Launch gates")).toBeVisible();
  await expect(
    page.getByText("Consensus reached. Consumer policy read is allowed.").first(),
  ).toBeVisible();

  await page.getByRole("button", { name: "Breach" }).click();
  await expect(page.getByText("Risk threshold breached. Policy action is paused.").first()).toBeVisible();
  await expect(page.getByText("Breach").first()).toBeVisible();

  await page.getByRole("button", { name: "Quorum gap" }).click();
  await expect(page.getByText("Feed quorum not met. Policy action is paused.").first()).toBeVisible();

  await page.getByRole("button", { name: "Empty" }).click();
  await expect(
    page.getByText("No operator reports are available for this feed in the current scenario."),
  ).toBeVisible();
  await expect(
    page.getByText("Connect a devnet wallet to submit operator/admin actions."),
  ).toBeVisible();
});
