import { defineChain } from "viem";

export const hyperevmTestnet = defineChain({
  id: 998,
  name: "HyperEVM Testnet",
  nativeCurrency: {
    name: "HYPE",
    symbol: "HYPE",
    decimals: 18
  },
  rpcUrls: {
    default: {
      http: ["https://rpcs.chain.link/hyperevm/testnet"]
    },
    public: {
      http: ["https://rpcs.chain.link/hyperevm/testnet"]
    }
  },
  blockExplorers: {
    default: {
      name: "HyperEVM Testnet Explorer",
      url: "https://explore-testnet.hyperpc.app/"
    }
  },
  testnet: true
});

export const deploymentConfig = {
  chain: hyperevmTestnet,
  faucetUrl: "https://app.hyperliquid-testnet.xyz/drip",
  explorerUrl: "https://explore-testnet.hyperpc.app/",
  rpcUrl: "https://rpcs.chain.link/hyperevm/testnet",
  expectedChainId: 998,
  testnetCurrency: "HYPE",
  mockUsdcSymbol: "USDC",
  mockUsdcDecimals: 6
} as const;
