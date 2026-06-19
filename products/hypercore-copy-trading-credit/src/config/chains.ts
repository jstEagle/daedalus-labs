export const hyperEvmTestnet = {
  id: 998,
  name: "HyperEVM Testnet",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpcs.chain.link/hyperevm/testnet"] },
    public: { http: ["https://rpcs.chain.link/hyperevm/testnet"] }
  },
  blockExplorers: {
    default: { name: "HyperEVM Testnet Explorer", url: "https://explore-testnet.hyperpc.app/" }
  },
  faucetUrl: "https://app.hyperliquid-testnet.xyz/drip"
} as const;

export const defaultContracts = {
  asset: null,
  traderRegistry: null,
  covenantPolicy: null,
  hyperCoreReader: null,
  creditVault: null
} as const;
