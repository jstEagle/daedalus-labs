export const hyperliquidConfig = {
  api: {
    testnet: "https://api.hyperliquid-testnet.xyz",
    mainnet: "https://api.hyperliquid.xyz"
  },
  hyperevm: {
    testnetChainId: 998,
    mainnetChainId: 999,
    testnetRpcUrl: "https://rpc.hyperliquid-testnet.xyz/evm",
    testnetFallbackRpcUrls: ["https://rpcs.chain.link/hyperevm/testnet"],
    mainnetRpcUrl: "https://rpc.hyperliquid.xyz/evm",
    mainnetFallbackRpcUrls: []
  },
  systemContracts: {
    coreWriter: "0x3333333333333333333333333333333333333333",
    hypeTransfer: "0x2222222222222222222222222222222222222222"
  },
  readPrecompiles: {
    base: "0x0000000000000000000000000000000000000800",
    perpOraclePrice: "0x0000000000000000000000000000000000000807",
    l1BlockNumber: "0x0000000000000000000000000000000000000809"
  }
} as const;
