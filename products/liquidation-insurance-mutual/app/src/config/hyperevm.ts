import { defineChain } from "viem";
import chains from "../../../config/chains.json";

const testnet = chains.hyperevmTestnet;

export const hyperevmTestnet = defineChain({
  id: testnet.id,
  name: testnet.name,
  nativeCurrency: testnet.nativeCurrency,
  rpcUrls: {
    default: {
      http: [testnet.rpcUrl],
    },
  },
  blockExplorers: {
    default: {
      name: "HyperEVM Testnet Explorer",
      url: testnet.explorerUrl,
    },
  },
  testnet: true,
});

export const fundingInstructions = {
  faucetUrl: testnet.hyperliquidFaucetUrl,
  note: "Official testnet faucet requires a mainnet deposit from the same address before claiming 1,000 mock USDC.",
};
