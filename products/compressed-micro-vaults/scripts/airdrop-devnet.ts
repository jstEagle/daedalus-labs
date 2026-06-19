import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

const keypairPath = process.env.POCKETVAULT_DEPLOYER_KEYPAIR_PATH || join(homedir(), ".config/solana/id.json");

function solana(args: string[]) {
  return execFileSync("solana", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

solana(["config", "set", "-ud"]);

if (!existsSync(keypairPath)) {
  execFileSync("solana-keygen", ["new", "--no-bip39-passphrase", "--silent", "--outfile", keypairPath], {
    stdio: "inherit"
  });
}

const address = solana(["address", "--keypair", keypairPath]);
console.log(`PocketVault deployer: ${address}`);
console.log(solana(["airdrop", "2", address, "--url", "devnet"]));
console.log(solana(["balance", address, "--url", "devnet"]));
