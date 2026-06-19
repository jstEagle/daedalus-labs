import { Connection, PublicKey, clusterApiUrl } from "@solana/web3.js";
import { pocketVaultConfig } from "@/config";

export function createDevnetConnection(): Connection {
  const endpoint = pocketVaultConfig.rpcUrl || clusterApiUrl("devnet");
  return new Connection(endpoint, "confirmed");
}

export function getProgramId(): PublicKey {
  return new PublicKey(pocketVaultConfig.programId);
}

export function explorerAddressUrl(address: string): string {
  return `https://explorer.solana.com/address/${address}?cluster=${pocketVaultConfig.cluster}`;
}
