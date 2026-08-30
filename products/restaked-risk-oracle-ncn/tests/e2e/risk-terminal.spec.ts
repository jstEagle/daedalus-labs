import { expect, test } from "@playwright/test";

test("SentryNet launch candidate exposes product, terminal, simulator, and wallet states", async ({
  page,
}) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", {
      name: "A risk oracle network protocols can actually route through.",
    }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Select Wallet|Connect Wallet/ })).toBeVisible();
  await expect(page.getByText("Onchain risk map")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Consensus, severity/ })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /SOL-USDC-DIVERGENCE/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Authorized operator set" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Launch gates", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Consensus reached. Consumer policy read is allowed.").first(),
  ).toBeVisible();

  await page.getByRole("button", { name: "Breach", exact: true }).first().click();
  await expect(page.getByText("Risk threshold breached. Policy action is paused.").first()).toBeVisible();
  await expect(page.getByText("Breach").first()).toBeVisible();

  await page.getByRole("button", { name: "Quorum gap", exact: true }).first().click();
  await expect(page.getByText("Feed quorum not met. Policy action is paused.").first()).toBeVisible();

  await page.getByRole("button", { name: "Empty", exact: true }).first().click();
  await expect(
    page.getByText("No reports in this scenario"),
  ).toBeVisible();
  await expect(
    page.getByText("Connect a devnet wallet to submit operator/admin actions."),
  ).toBeVisible();

  await page.getByRole("button", { name: "Evidence check", exact: true }).first().click();
  await expect(page.getByText("2 rejected evidence checks")).toBeVisible();
  await expect(page.getByText("Rejected vote evidence")).toBeVisible();
  await expect(page.getByText("Runbook path")).toBeVisible();
});
