import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pocketVaultConfig } from "../src/config";

const keypairPath = process.env.POCKETVAULT_DEPLOYER_KEYPAIR_PATH || join(homedir(), ".config/solana/id.json");

function solana(args: string[]) {
  return execFileSync("solana", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

if (!existsSync(keypairPath)) {
  throw new Error(
    `Deployer keypair not found at ${keypairPath}. Set POCKETVAULT_DEPLOYER_KEYPAIR_PATH to a funded devnet keypair.`
  );
}

const address = solana(["address", "--keypair", keypairPath]);
const balance = solana(["balance", address, "--url", pocketVaultConfig.rpcUrl]);

console.log(`PocketVault deployer: ${address}`);
console.log(`RPC: ${pocketVaultConfig.rpcUrl}`);
console.log(`Balance: ${balance}`);
