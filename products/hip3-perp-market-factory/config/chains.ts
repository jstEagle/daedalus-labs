import { defineChain } from "viem";

export const hyperEvmTestnet = defineChain({
  id: 998,
  name: "HyperEVM Testnet",
  nativeCurrency: {
    decimals: 18,
    name: "HYPE",
    symbol: "HYPE"
  },
  rpcUrls: {
    default: {
      http: ["https://rpc.hyperliquid-testnet.xyz/evm"]
    },
    public: {
      http: ["https://rpc.hyperliquid-testnet.xyz/evm"]
    }
  },
  blockExplorers: {
    default: {
      name: "HyperEVM Testnet Explorer",
      url: "https://explore-testnet.hyperpc.app"
    }
  },
  testnet: true
});

export const hyperEvmMainnet = defineChain({
  id: 999,
  name: "HyperEVM",
  nativeCurrency: {
    decimals: 18,
    name: "HYPE",
    symbol: "HYPE"
  },
  rpcUrls: {
    default: {
      http: ["https://rpc.hyperliquid.xyz/evm"]
    },
    public: {
      http: ["https://rpc.hyperliquid.xyz/evm"]
    }
  }
});

export const supportedChains = [hyperEvmTestnet, hyperEvmMainnet] as const;
