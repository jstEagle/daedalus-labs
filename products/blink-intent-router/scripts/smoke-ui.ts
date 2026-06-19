import { chromium, expect } from "@playwright/test";

const baseUrl = process.env.SMOKE_BASE_URL ?? "http://localhost:3000";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Blink Intent Router" })).toBeVisible();
  await expect(page.getByRole("button", { name: /select wallet/i })).toBeVisible();
  await expect(page.getByText("Intent ready for wallet preview")).toBeVisible();
  await expect(page.getByRole("button", { name: "Build transaction" })).toBeVisible();

  await page.getByRole("button", { name: "Build transaction" }).click();
  await expect(page.getByText("Connect Phantom or Solflare before building the wallet preview.")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 900 });
  await expect(page.getByRole("heading", { name: "Compile a shareable execution link" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Build and sign the same transaction returned by the Blink" })).toBeVisible();
} finally {
  await browser.close();
}

console.log(JSON.stringify({ ok: true, baseUrl }, null, 2));
