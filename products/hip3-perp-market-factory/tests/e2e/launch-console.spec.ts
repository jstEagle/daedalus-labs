import { expect, test } from "@playwright/test";

test("launch console renders primary flow and no-wallet state", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: /Deploy a governed perp DEX/ })).toBeVisible();
  await expect(page.getByText("HyperEVM testnet", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Seed Markets" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "AI Basket Perp" })).toBeVisible();

  const prepareButton = page.getByRole("button", { name: "Prepare unsigned payload" });
  await expect(prepareButton).toBeDisabled();

  await page.getByRole("checkbox", { name: "Oracle updater isolated from treasury" }).check();
  await page.getByRole("checkbox", { name: "First three markets pass risk review" }).check();
  await page.getByRole("checkbox", { name: "OI caps fit seed liquidity" }).check();
  await page.getByRole("checkbox", { name: "CoreWriter action payloads generated but not auto-sent" }).check();
  await expect(page.getByText("6/6")).toBeVisible();
  await expect(prepareButton).toBeDisabled();

  await page.getByRole("button", { name: "Connect EVM wallet" }).click();
  await expect(page.getByText("No injected EVM wallet found")).toBeVisible();
});

test("mock wallet enables unsigned proposal preparation", async ({ page }) => {
  await page.addInitScript(() => {
    const listeners: Record<string, Array<(...args: unknown[]) => void>> = {};
    (window as Window & { ethereum?: unknown }).ethereum = {
      async request({ method }: { method: string; params?: unknown[] | object }) {
        if (method === "wallet_switchEthereumChain") return null;
        if (method === "wallet_addEthereumChain") return null;
        if (method === "eth_chainId") return "0x3e6";
        if (method === "eth_requestAccounts") return ["0x1111111111111111111111111111111111111111"];
        if (method === "eth_getBalance") return "0xde0b6b3a7640000";
        throw new Error(`Unhandled wallet method: ${method}`);
      },
      on(event: string, listener: (...args: unknown[]) => void) {
        listeners[event] = [...(listeners[event] ?? []), listener];
      },
      removeListener(event: string, listener: (...args: unknown[]) => void) {
        listeners[event] = (listeners[event] ?? []).filter((candidate) => candidate !== listener);
      }
    };
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Connect EVM wallet" }).click();
  await expect(page.getByText("Wallet connected on HyperEVM testnet.")).toBeVisible();
  await expect(page.getByText("0x1111...1111")).toBeVisible();

  await page.getByRole("checkbox", { name: "Oracle updater isolated from treasury" }).check();
  await page.getByRole("checkbox", { name: "First three markets pass risk review" }).check();
  await page.getByRole("checkbox", { name: "OI caps fit seed liquidity" }).check();
  await page.getByRole("checkbox", { name: "CoreWriter action payloads generated but not auto-sent" }).check();

  const prepareButton = page.getByRole("button", { name: "Prepare unsigned payload" });
  await expect(prepareButton).toBeEnabled();
  await prepareButton.click();
  await expect(page.getByText("Unsigned HIP-3 payload prepared.")).toBeVisible();
  await expect(page.getByText("\"setOpenInterestCaps\"")).toBeVisible();
});
