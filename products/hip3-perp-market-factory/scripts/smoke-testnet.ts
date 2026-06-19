import { createPublicClient, http } from "viem";
import { hyperEvmTestnet } from "../config/chains";
import { hyperliquidConfig } from "../config/hyperliquid";

async function main() {
  const client = createPublicClient({
    chain: hyperEvmTestnet,
    transport: http(hyperliquidConfig.hyperevm.testnetRpcUrl)
  });

  const [chainId, blockNumber] = await Promise.all([client.getChainId(), client.getBlockNumber()]);
  if (chainId !== hyperEvmTestnet.id) {
    throw new Error(`Unexpected chain id ${chainId}`);
  }

  console.log(
    JSON.stringify(
      {
        chainId,
        blockNumber: blockNumber.toString(),
        rpcUrl: hyperliquidConfig.hyperevm.testnetRpcUrl,
        coreWriter: hyperliquidConfig.systemContracts.coreWriter,
        perpOraclePricePrecompile: hyperliquidConfig.readPrecompiles.perpOraclePrice
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
