import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pocketVaultConfig } from "../src/config";

const root = resolve(import.meta.dirname, "..");
const contractsDir = join(root, "contracts");
const keypairPath = process.env.POCKETVAULT_DEPLOYER_KEYPAIR_PATH || join(homedir(), ".config/solana/id.json");
const programKeypair =
  process.env.POCKETVAULT_PROGRAM_KEYPAIR_PATH || join(contractsDir, "target/deploy/micro_vaults-keypair.json");

function run(command: string, args: string[], cwd = root) {
  console.log(`$ ${command} ${args.join(" ")}`);
  execFileSync(command, args, { cwd, stdio: "inherit" });
}

function capture(command: string, args: string[], cwd = root) {
  return execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
}

run("solana", ["config", "set", "--url", pocketVaultConfig.rpcUrl]);

if (!existsSync(keypairPath)) {
  run("solana-keygen", ["new", "--no-bip39-passphrase", "--silent", "--outfile", keypairPath]);
}

if (!existsSync(programKeypair)) {
  throw new Error(
    `Program keypair is required at ${programKeypair}. It must match checked-in programId ${pocketVaultConfig.programId}; refusing to generate a new program ID.`
  );
}

const programKeypairAddress = capture("solana", ["address", "--keypair", programKeypair]);
if (programKeypairAddress !== pocketVaultConfig.programId) {
  throw new Error(
    `Program keypair ${programKeypairAddress} does not match checked-in programId ${pocketVaultConfig.programId}. Set POCKETVAULT_PROGRAM_KEYPAIR_PATH to the matching keypair or update config/source deliberately.`
  );
}

run("solana", ["address", "--keypair", keypairPath]);
run("solana", ["balance", "--keypair", keypairPath, "--url", pocketVaultConfig.rpcUrl]);
run("anchor", ["build", "--ignore-keys"], contractsDir);
run(
  "anchor",
  [
    "program",
    "deploy",
    "--provider.cluster",
    pocketVaultConfig.rpcUrl,
    "--provider.wallet",
    keypairPath,
    "--program-keypair",
    programKeypair,
    "--",
    "--max-sign-attempts",
    "20",
    "--use-rpc"
  ],
  contractsDir
);
