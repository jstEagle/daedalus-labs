import { pocketVaultConfig } from "@/config";
import type { GoalVault } from "@/lib/vault";

export type CompressedReceipt = {
  adapter: "stub" | "bubblegum";
  assetId: string;
  merkleTree: string;
  metadataUri: string;
  proofStatus: "mocked" | "not_configured" | "verified";
  productionPath: string[];
};

export interface ReceiptAdapter {
  mintGoalReceipt(goal: GoalVault): Promise<CompressedReceipt>;
}

export class StubReceiptAdapter implements ReceiptAdapter {
  async mintGoalReceipt(goal: GoalVault): Promise<CompressedReceipt> {
    return {
      adapter: "stub",
      assetId: goal.receiptId,
      merkleTree: "local-deterministic-merkle-tree",
      metadataUri: `pocketvault://receipt/${goal.id}`,
      proofStatus: "mocked",
      productionPath: [
        "Create a devnet Bubblegum Merkle tree owned by the vault authority.",
        "Mint a compressed NFT receipt with goal metadata and the goal PDA reference.",
        "Store the compressed asset id and proof hash on the goal account."
      ]
    };
  }
}

export class BubblegumReceiptAdapter implements ReceiptAdapter {
  async mintGoalReceipt(goal: GoalVault): Promise<CompressedReceipt> {
    const merkleTree = pocketVaultConfig.compression.merkleTreeAddress;
    const hasConfiguredTree = typeof merkleTree === "string" && merkleTree.length > 0;

    return {
      adapter: "bubblegum",
      assetId: goal.receiptId,
      merkleTree: hasConfiguredTree ? merkleTree : "unconfigured-devnet-merkle-tree",
      metadataUri: `https://api.pocketvault.local/receipts/${goal.id}.json`,
      proofStatus: hasConfiguredTree ? "mocked" : "not_configured",
      productionPath: [
        `Use Bubblegum program ${pocketVaultConfig.compression.bubblegumProgramId}.`,
        "Create and fund a devnet Merkle tree, then set compression.merkleTreeAddress.",
        "Call the Bubblegum mint instruction through the Solana wallet signer.",
        `Fetch and verify asset proofs through ${pocketVaultConfig.compression.zkCompressionApiBaseUrl}.`
      ]
    };
  }
}

export function createReceiptAdapter(): ReceiptAdapter {
  if (pocketVaultConfig.compression.mode === "stub") {
    return new StubReceiptAdapter();
  }
  return new BubblegumReceiptAdapter();
}
