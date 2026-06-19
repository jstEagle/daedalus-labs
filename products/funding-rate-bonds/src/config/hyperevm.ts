import deployments from "../../config/deployments.testnet.json";
import chainConfig from "../../config/hyperevm-testnet.json";

export const hyperevmTestnet = {
  id: chainConfig.chainId,
  name: chainConfig.name,
  nativeCurrency: {
    name: chainConfig.currency,
    symbol: chainConfig.currency,
    decimals: 18
  },
  rpcUrls: {
    default: { http: [chainConfig.rpcUrl] },
    public: { http: [chainConfig.rpcUrl] }
  },
  blockExplorers: {
    default: {
      name: "HyperEVM Explorer",
      url: chainConfig.explorerUrl
    }
  },
  testnet: true
} as const;

export const productConfig = {
  chain: chainConfig,
  deployments
};
