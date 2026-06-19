import { hyperEvmTestnet } from "./chains";
import { hyperliquidConfig } from "./hyperliquid";
import type { defaultLaunchProfile, MarginMode, MarketDraft } from "./launch-profile";

type LaunchProfile = typeof defaultLaunchProfile;

type RegisterAssetRequest2 = {
  coin: string;
  szDecimals: number;
  oraclePx: string;
  marginTableId: number;
  marginMode: MarginMode;
};

type RegisterAssetRequest = {
  coin: string;
  szDecimals: number;
  oraclePx: string;
  marginTableId: number;
  onlyIsolated: boolean;
};

function sortMarkets(markets: readonly MarketDraft[]) {
  return [...markets].sort((a, b) => a.coin.localeCompare(b.coin));
}

function registerAssetRequest2(market: MarketDraft): RegisterAssetRequest2 {
  return {
    coin: market.coin,
    szDecimals: market.szDecimals,
    oraclePx: market.oraclePx,
    marginTableId: market.marginTableId,
    marginMode: market.marginMode
  };
}

function registerAssetRequest(market: MarketDraft): RegisterAssetRequest {
  return {
    coin: market.coin,
    szDecimals: market.szDecimals,
    oraclePx: market.oraclePx,
    marginTableId: market.marginTableId,
    onlyIsolated: market.marginMode !== "normal"
  };
}

function marginModeUpdates(markets: readonly MarketDraft[]) {
  return sortMarkets(markets)
    .filter((market) => market.marginMode !== "normal")
    .map((market) => [market.coin, market.marginMode] as const);
}

export function buildHip3UnsignedPayload(profile: LaunchProfile) {
  const sortedMarkets = sortMarkets(profile.markets);
  const firstMarket = profile.markets[0];
  const additionalMarkets = profile.markets.slice(1);
  const totalNotionalOiCap = profile.markets.reduce((sum, market) => sum + market.notionalOiCap, 0);

  if (!firstMarket) {
    throw new Error("At least one seed market is required");
  }

  return {
    type: "perpDeploy",
    status: "unsigned-draft",
    protocolReferences: {
      hip3Actions: "https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/hip-3-deployer-actions",
      coreWriter:
        "https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm/interacting-with-hypercore"
    },
    chain: {
      name: hyperEvmTestnet.name,
      chainId: hyperEvmTestnet.id,
      rpcUrl: hyperliquidConfig.hyperevm.testnetRpcUrl,
      fallbackRpcUrls: hyperliquidConfig.hyperevm.testnetFallbackRpcUrls
    },
    operatorInputsRequired: {
      maxGasWei: "query perp deploy auction before signing; 0 uses reserve deployment",
      feeRecipientAddress: profile.feeRecipientRole,
      oracleUpdaterAddress: profile.oracleUpdaterRole,
      signer: "funded Hyperliquid testnet deployer"
    },
    unresolvedInputsBlockSigning: [
      "Replace role labels with concrete fee recipient and oracle updater addresses.",
      "Query the current deploy auction and set a maxGas value acceptable to the deployer.",
      "Review oracle, mark, and external perp price update automation before enabling live markets."
    ],
    unsignedActions: [
      {
        type: "perpDeploy",
        registerAsset2: {
          dex: profile.dexCode,
          schema: {
            fullName: profile.fullName,
            collateralToken: profile.collateralTokenIndex
          },
          assetRequest: registerAssetRequest2(firstMarket)
        }
      },
      ...additionalMarkets.map((market) => ({
        type: "perpDeploy",
        registerAsset: {
          dex: profile.dexCode,
          assetRequest: registerAssetRequest(market)
        }
      })),
      {
        type: "perpDeploy",
        setOpenInterestCaps: sortedMarkets.map((market) => [market.coin, market.notionalOiCap] as const)
      },
      {
        type: "perpDeploy",
        setMarginModes: marginModeUpdates(profile.markets)
      },
      {
        type: "perpDeploy",
        setFeeScale: {
          dex: profile.dexCode,
          scale: profile.feeScale
        }
      },
      ...sortedMarkets.map((market) => ({
        type: "perpDeploy",
        setPerpAnnotation: {
          coin: market.coin,
          category: market.category,
          description: market.description,
          displayName: market.displayName,
          keywords: [market.category, "factor", "seed"]
        }
      }))
    ],
    risk: {
      totalNotionalOiCap,
      makerProgram: profile.makerProgram,
      coreWriterWritesEnabled: false,
      note: "Tuple lists are lexicographically sorted before signing. HIP-3 deployer API actions are kept separate from CoreWriter raw action bytes."
    },
    markets: sortedMarkets.map(registerAssetRequest2)
  } as const;
}
