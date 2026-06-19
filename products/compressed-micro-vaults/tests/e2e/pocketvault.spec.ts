import { expect, test } from "@playwright/test";

test("renders dashboard and creates a receipt-backed goal", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("PocketVault").first()).toBeVisible();
  await expect(page.getByText("Tiny goal vaults with compressed receipt paths.")).toBeVisible();
  await expect(page.getByLabel("Connection and adapter state").getByText("Demo wallet")).toBeVisible();
  await expect(page.getByLabel("Connection and adapter state").getByText("stub")).toBeVisible();

  await page.getByLabel("Goal name").fill("Tax reserve");
  await page.getByLabel("Target SOL").fill("2");
  await page.getByRole("button", { name: "Goal receipt" }).click();

  await expect(page.getByRole("button", { name: /Tax reserve/ })).toBeVisible();
  await expect(page.getByText(/Created Tax reserve/)).toBeVisible();
  await expect(page.getByLabel("Production compression path")).toContainText("Bubblegum Merkle tree");
});

test("queues, settles, and withdraws from the selected goal", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: /Emergency cash/ }).click();
  await page.getByLabel("Amount SOL").fill("0.05");
  await page.getByRole("button", { name: "Add to goal" }).click();

  await expect(page.getByText("Deposit queued locally.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to goal" })).toBeDisabled();
  await page.getByRole("button", { name: "Settle", exact: true }).click();

  await expect(page.getByText("Batch closed locally.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to goal" })).toBeEnabled();

  await page.getByLabel("Amount SOL").fill("0.01");
  await page.getByRole("button", { name: "Withdraw" }).click();
  await expect(page.getByText("Withdrawal prepared locally.")).toBeVisible();
});
