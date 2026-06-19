import { expect, test } from "@playwright/test";

test("renders launch dashboard states and role flows", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Trader credit lines with covenant-gated capital." })).toBeVisible();
  await expect(page.getByText("Deployment pending")).toBeVisible();
  await expect(page.getByText("Mock adapter loaded")).toBeVisible();

  await page.getByRole("button", { name: "depositor" }).click();
  await expect(page.getByText("Deposit senior tranche")).toBeVisible();
  await page.getByRole("button", { name: "Junior" }).click();
  await expect(page.getByText("Deposit junior tranche")).toBeVisible();

  await page.getByRole("button", { name: /SOL breakout intraday/ }).click();
  await expect(page.getByText("Daily loss stop breached")).toBeVisible();
  await expect(page.getByRole("button", { name: "Stage Deposit" })).toBeDisabled();

  await page.getByRole("button", { name: "Connect" }).click();
  await expect(page.getByText("No injected EVM wallet found.")).toBeVisible();
});

test("connects an injected wallet and stages a permitted action", async ({ page }) => {
  await page.addInitScript(() => {
    let chainId = "0x1";
    const requests: string[] = [];

    window.ethereum = {
      request: async ({ method }: { method: string; params?: unknown[] }) => {
        requests.push(method);
        if (method === "eth_requestAccounts") {
          return ["0x1111111111111111111111111111111111111111"];
        }
        if (method === "eth_chainId") {
          return chainId;
        }
        if (method === "wallet_switchEthereumChain") {
          chainId = "0x3e6";
          return null;
        }
        if (method === "wallet_addEthereumChain") {
          chainId = "0x3e6";
          return null;
        }
        throw new Error(`Unexpected wallet method: ${method}`);
      }
    };

    Object.defineProperty(window, "__meritLineWalletRequests", {
      value: requests
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Connect" }).click();

  await expect(page.getByRole("button", { name: "0x1111...1111" })).toBeVisible();
  await expect(page.getByText("Wallet connected on HyperEVM testnet.")).toBeVisible();
  await expect(page.getByText("Reader path")).toBeVisible();

  await page.getByRole("button", { name: "Approve Line" }).click();
  await expect(page.getByText("Approval prepared for $200,000. Contract addresses are still pending testnet deployment.")).toBeVisible();

  const walletRequests = await page.evaluate(
    () => (window as unknown as { __meritLineWalletRequests: string[] }).__meritLineWalletRequests
  );
  expect(walletRequests).toContain("wallet_switchEthereumChain");
});
