import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createPublicClient, createWalletClient, http, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hyperEvmTestnet } from "../config/chains";
import { hyperliquidConfig } from "../config/hyperliquid";

type ForgeArtifact = {
  abi: unknown[];
  bytecode: { object: Hex };
};

async function artifact(name: string): Promise<ForgeArtifact> {
  const path = join(process.cwd(), "out", `${name}.sol`, `${name}.json`);
  return JSON.parse(await readFile(path, "utf8")) as ForgeArtifact;
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

async function main() {
  const privateKey = requiredEnv("DEPLOYER_PRIVATE_KEY") as Hex;
  const owner = (process.env.FACTORY_OWNER ?? privateKeyToAccount(privateKey).address) as Address;
  const account = privateKeyToAccount(privateKey);
  const client = createWalletClient({
    account,
    chain: hyperEvmTestnet,
    transport: http(hyperliquidConfig.hyperevm.testnetRpcUrl)
  });
  const publicClient = createPublicClient({
    chain: hyperEvmTestnet,
    transport: http(hyperliquidConfig.hyperevm.testnetRpcUrl)
  });

  const factory = await artifact("ForgePerpsFactory");
  const checklist = await artifact("LaunchChecklist");
  const coreWriter = await artifact("CoreWriterAdapter");
  const feeRouter = await artifact("FeeRouter");
  const precompileAdapter = await artifact("HyperCorePrecompileAdapter");

  const factoryHash = await client.deployContract({
    abi: factory.abi,
    bytecode: factory.bytecode.object,
    args: [owner]
  });

  const checklistHash = await client.deployContract({
    abi: checklist.abi,
    bytecode: checklist.bytecode.object,
    args: [
      owner,
      [
        "Factory owner set to launch multisig",
        "Fee recipient routed through FeeRouter",
        "Oracle updater isolated from treasury",
        "CoreWriter writes remain gated"
      ]
    ]
  });

  const coreWriterHash = await client.deployContract({
    abi: coreWriter.abi,
    bytecode: coreWriter.bytecode.object,
    args: [owner, hyperliquidConfig.systemContracts.coreWriter]
  });

  const feeRouterHash = await client.deployContract({
    abi: feeRouter.abi,
    bytecode: feeRouter.bytecode.object,
    args: [owner, [{ recipient: owner, bps: 10_000 }]]
  });

  const precompileAdapterHash = await client.deployContract({
    abi: precompileAdapter.abi,
    bytecode: precompileAdapter.bytecode.object,
    args: [
      hyperliquidConfig.readPrecompiles.perpOraclePrice,
      hyperliquidConfig.readPrecompiles.l1BlockNumber
    ]
  });

  const [factoryReceipt, checklistReceipt, coreWriterReceipt, feeRouterReceipt, precompileAdapterReceipt] = await Promise.all([
    publicClient.waitForTransactionReceipt({ hash: factoryHash }),
    publicClient.waitForTransactionReceipt({ hash: checklistHash }),
    publicClient.waitForTransactionReceipt({ hash: coreWriterHash }),
    publicClient.waitForTransactionReceipt({ hash: feeRouterHash }),
    publicClient.waitForTransactionReceipt({ hash: precompileAdapterHash })
  ]);

  console.log(
    JSON.stringify(
      {
        owner,
        chainId: hyperEvmTestnet.id,
        rpcUrl: hyperliquidConfig.hyperevm.testnetRpcUrl,
        factory: factoryReceipt.contractAddress,
        checklist: checklistReceipt.contractAddress,
        coreWriterAdapter: coreWriterReceipt.contractAddress,
        feeRouter: feeRouterReceipt.contractAddress,
        hyperCorePrecompileAdapter: precompileAdapterReceipt.contractAddress,
        transactions: {
          factoryHash,
          checklistHash,
          coreWriterHash,
          feeRouterHash,
          precompileAdapterHash
        }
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
