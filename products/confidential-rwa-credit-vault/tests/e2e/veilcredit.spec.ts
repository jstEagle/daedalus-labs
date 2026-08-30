import { expect, test } from "@playwright/test";

test("renders the launch-candidate workspace without wallet extensions", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });

  await page.goto("/");

  await expect(page.getByRole("heading", { name: /confidential receivables/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /select wallet|connect wallet/i })).toBeVisible();
  await expect(page.getByText(/wallet connection required/i)).toBeVisible();

  await scrollButtonIntoVisualViewport(page, "Junior reserve notes");
  await page.getByRole("button", { name: /junior reserve notes/i }).click();
  await page.getByLabel(/subscription amount/i).fill("100000");
  await expect(page.getByText(/junior reserve notes order passed/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /sign subscription intent/i })).toBeDisabled();
  await expect(page.getByText(/devnet transaction/i)).toBeVisible();
  await expect(page.getByText(/5 launch components pending/i)).toBeVisible();

  await scrollButtonIntoVisualViewport(page, "Issuer");
  await page.getByRole("tab", { name: /issuer/i }).click();
  await expect(page.getByRole("heading", { name: /receivable approval queue/i })).toBeVisible();
  await scrollButtonIntoVisualViewport(page, "Approve");
  await page.getByRole("button", { name: "Approve" }).first().click();
  await expect(page.getByText("2 reviews pending")).toBeVisible();
  await expect(page.getByText(/repayment escrow and auditor view authority are deployed/i)).toBeVisible();
  await expect(page.getByText(/payer funding/i)).toHaveCount(0);

  await scrollButtonIntoVisualViewport(page, "Auditor");
  await page.getByRole("tab", { name: /auditor/i }).click();
  await expect(page.getByRole("heading", { name: /disclosure package/i })).toBeVisible();
  await page.getByRole("button", { name: /publish auditor attestation/i }).click();
  await expect(page.getByText(/attestation staged/i)).toBeVisible();

  await expect(page.getByText(/waterfall satisfied/i)).toBeVisible();
  await expect(page.getByRole("heading", { name: /not mainnet or testnet live/i })).toBeVisible();
  await expect(page.getByText(/token-2022 mints/i)).toBeVisible();
  await expect(page.getByText(/launch gaps explicit/i)).toBeVisible();

  expect(consoleErrors).toEqual([]);
});

async function scrollButtonIntoVisualViewport(page: import("@playwright/test").Page, text: string) {
  await page.evaluate((buttonText) => {
    const button = [...document.querySelectorAll("button")].find((candidate) =>
      candidate.textContent?.includes(buttonText),
    );
    if (!button) return;

    const top = button.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: Math.max(0, top - 260), behavior: "instant" });
  }, text);
}
