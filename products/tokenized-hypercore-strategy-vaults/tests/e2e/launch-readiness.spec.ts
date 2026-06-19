import { expect, test } from "@playwright/test";

test("renders launch-readiness dashboard with undeployed-vault blockers", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });

  await page.goto("/");

  await expect(page.getByText("StrataCore").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Allocator flows" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Manager console" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Deploy vault first" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Submit CoreWriter action" })).toBeDisabled();
  await expect(page.getByText("Connect an EVM wallet before signing.")).toBeVisible();
  await expect(page.getByText("CoreWriter submissions require a queued action")).toBeVisible();

  await expect(page.locator("[data-nextjs-dialog], .vite-error-overlay, #webpack-dev-server-client-overlay")).toHaveCount(0);
  expect(consoleErrors).toEqual([]);
});
