import { expect, test } from "@playwright/test";

test("renders the launch-candidate shell and creates a receipt-backed goal", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByText("PocketVault").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /Consumer savings vaults/ })).toBeVisible();
  await expect(page.getByText("Launch candidate surface")).toBeVisible();
  await expect(page.getByText("Compressed micro-vaults")).toBeVisible();

  await page.getByRole("button", { name: /Open saver app/ }).click();
  await expect(page.getByRole("heading", { name: /complete inspectable app surface/ })).toBeVisible();
  await expect(page.getByText("Connect to check devnet SOL")).toBeVisible();
  await expect(page.locator("#dashboard").getByText("demo only")).toBeVisible();

  await page.getByLabel("Goal name").fill("Tax reserve");
  await page.getByLabel("Target SOL").fill("2");
  await page.getByRole("button", { name: /Create goal receipt/ }).click();

  await expect(page.getByRole("button", { name: /Tax reserve/ })).toBeVisible();
  await expect(page.getByText(/Created Tax reserve/)).toBeVisible();
  await expect(page.getByText("Compression adapter")).toBeVisible();
  await expect(page.getByText("local-deterministic-merkle-tree")).toBeVisible();
});

test("queues, settles, and withdraws from the selected goal", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: /Emergency cash/ }).click();
  await page.getByLabel("Amount SOL").fill("0.05");
  await page.getByRole("button", { name: "Add" }).click();

  await expect(page.getByText(/Deposit queued locally/)).toBeVisible();
  await expect(page.getByText(/Connect a devnet wallet to prepare live program transactions/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Add" })).toBeDisabled();
  await page.getByRole("button", { name: "Settle", exact: true }).click();

  await expect(page.getByText(/Batch closed locally/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Add" })).toBeEnabled();

  await page.getByLabel("Amount SOL").fill("0.01");
  await page.getByRole("button", { name: "Withdraw" }).click();
  await expect(page.getByText(/Withdrawal completed locally/)).toBeVisible();
});
