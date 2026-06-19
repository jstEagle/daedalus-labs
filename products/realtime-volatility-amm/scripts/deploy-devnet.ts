import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { appConfig } from "../src/config";

const solanaBin = "/Users/justus/.local/share/solana/install/active_release/bin";
process.env.PATH = `${solanaBin}:${process.env.PATH ?? ""}`;

function commandExists(command: string): boolean {
  return spawnSync("zsh", ["-lc", `command -v ${command}`], { stdio: "ignore" }).status === 0;
}

function run(command: string, cwd = process.cwd()) {
  const result = spawnSync("zsh", ["-lc", command], { cwd, stdio: "inherit", env: process.env });
  if (result.status !== 0) {
    throw new Error(`Command failed: ${command}`);
  }
}

function output(command: string, cwd = process.cwd()): string {
  const result = spawnSync("zsh", ["-lc", command], { cwd, encoding: "utf8", env: process.env });
  if (result.status !== 0) {
    throw new Error(`Command failed: ${command}`);
  }
  return result.stdout.trim();
}

const missing = ["solana", "anchor"].filter((command) => !commandExists(command));
if (missing.length > 0) {
  console.error(`Missing required CLI(s): ${missing.join(", ")}`);
  console.error("Install Solana CLI and Anchor, then rerun npm run devnet:deploy.");
  process.exit(1);
}

const keypairPath = join(homedir(), ".config/solana/id.json");

run("solana config set -ud");
if (!existsSync(keypairPath)) {
  run(`solana-keygen new --no-bip39-passphrase --silent -o ${keypairPath}`);
}
const deployer = output("solana address");
console.log(deployer);
run("solana airdrop 2 || true");
const balanceText = output("solana balance");
const balance = Number.parseFloat(balanceText.replace(" SOL", ""));
if (!Number.isFinite(balance) || balance < 2) {
  throw new Error(`Devnet deploy requires at least 2 SOL; current balance is ${balanceText}. Fund the devnet keypair and rerun.`);
}
run("anchor build", join(process.cwd(), "contracts"));

const contractsDir = join(process.cwd(), "contracts");
const rootDeployDir = join(contractsDir, "target/deploy");
const rootProgram = join(rootDeployDir, "volta_amm.so");
const nestedProgram = join(contractsDir, "programs/volta_amm/target/deploy/volta_amm.so");
if (!existsSync(rootProgram) && existsSync(nestedProgram)) {
  copyFileSync(nestedProgram, rootProgram);
}

run("solana program deploy --program-id target/deploy/volta_amm-keypair.json target/deploy/volta_amm.so", contractsDir);

const statusDir = join(process.cwd(), "deployments");
if (!existsSync(statusDir)) {
  mkdirSync(statusDir);
}

const outputPath = join(statusDir, "devnet-addresses.json");
writeFileSync(
  outputPath,
  `${JSON.stringify(
    {
      cluster: appConfig.solanaCluster,
      rpcEndpoint: appConfig.rpcEndpoint,
      programName: appConfig.programName,
      configuredProgramId: appConfig.programId,
      deployer,
      deployerBalanceAfterDeploy: output("solana balance"),
      deployedAt: new Date().toISOString(),
      note: "Replace configuredProgramId after anchor keys sync if a new program keypair is generated.",
    },
    null,
    2,
  )}\n`,
);

console.log(`Wrote ${outputPath}`);
