import { expect, test } from "@playwright/test";

test("renders the investor, issuer, and auditor workflows without wallet extensions", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });

  await page.goto("/");

  await expect(page.getByRole("heading", { name: /tokenized receivables/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /select wallet/i })).toBeVisible();
  await expect(page.getByText(/wallet connection required/i)).toBeVisible();

  await scrollButtonIntoVisualViewport(page, "Junior reserve notes");
  await page.getByRole("button", { name: /junior reserve notes/i }).click();
  await page.getByLabel(/subscription amount/i).fill("100000");
  await expect(page.getByText(/junior reserve notes order passed/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /sign subscription intent/i })).toBeDisabled();

  await scrollButtonIntoVisualViewport(page, "issuer");
  await page.getByRole("tab", { name: "issuer" }).click();
  await expect(page.getByRole("heading", { name: /document and asset approval queue/i })).toBeVisible();
  await scrollButtonIntoVisualViewport(page, "Approve");
  await page.getByRole("button", { name: "Approve" }).first().click();
  await expect(page.getByText("2 reviews pending")).toBeVisible();

  await scrollButtonIntoVisualViewport(page, "auditor");
  await page.getByRole("tab", { name: "auditor" }).click();
  await expect(page.getByRole("heading", { name: /disclosure package/i })).toBeVisible();
  await page.getByRole("button", { name: /publish auditor attestation/i }).click();
  await expect(page.getByText(/attestation staged/i)).toBeVisible();

  await expect(page.getByText(/waterfall satisfied/i)).toBeVisible();
  await expect(page.getByRole("heading", { name: /devnet status/i })).toBeVisible();
  await expect(page.getByText(/token-2022 mints/i)).toBeVisible();
  await expect(page.getByText(/not testnet live/i)).toBeVisible();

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
