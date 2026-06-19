import {
  createInitializeDefaultAccountStateInstruction,
  createInitializeMintInstruction,
  createInitializeTransferFeeConfigInstruction,
  ExtensionType,
  getMintLen,
  TOKEN_2022_PROGRAM_ID,
} from "@solana/spl-token";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { vaultConfig } from "../config/vault.config";
import { token2022MintPlan } from "../contracts/prototype/rwaVault";

const payerPath = process.env.SOLANA_KEYPAIR_PATH;

if (!payerPath) {
  throw new Error("SOLANA_KEYPAIR_PATH is required and should point to a funded devnet keypair JSON file.");
}

const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(payerPath, "utf8")) as number[]));
const connection = new Connection(vaultConfig.network.rpcUrl, vaultConfig.network.commitment);
const plans = token2022MintPlan(vaultConfig);
const extensions = [
  ExtensionType.DefaultAccountState,
  ExtensionType.TransferFeeConfig,
];
const mintLen = getMintLen(extensions);
const lamportsPerMint = await connection.getMinimumBalanceForRentExemption(mintLen);
const payerBalance = await connection.getBalance(payer.publicKey);
const minimumLamports = lamportsPerMint * plans.length + 20_000;

console.log(`deploying VeilCredit Token-2022 prototype mints to ${vaultConfig.network.cluster}`);
console.log(`payer=${payer.publicKey.toBase58()}`);
console.log(`payerBalanceSol=${payerBalance / LAMPORTS_PER_SOL}`);
console.log(`minimumRequiredSol=${minimumLamports / LAMPORTS_PER_SOL}`);

if (payerBalance < minimumLamports) {
  throw new Error(
    [
      "Devnet deployer is underfunded for Token-2022 mint creation.",
      `payer=${payer.publicKey.toBase58()}`,
      `balanceSol=${payerBalance / LAMPORTS_PER_SOL}`,
      `minimumRequiredSol=${minimumLamports / LAMPORTS_PER_SOL}`,
      `fundingCommand=solana airdrop 2 --url ${vaultConfig.network.cluster} --keypair ${payerPath}`,
    ].join("\n"),
  );
}

const receipt = {
  product: "VeilCredit",
  cluster: vaultConfig.network.cluster,
  rpcUrl: vaultConfig.network.rpcUrl,
  commitment: vaultConfig.network.commitment,
  payer: payer.publicKey.toBase58(),
  token2022Program: TOKEN_2022_PROGRAM_ID.toBase58(),
  rwaVaultProgram: vaultConfig.addresses.rwaVaultProgram,
  confidentialTransferCaveat:
    "Installed @solana/spl-token package exposes the extension type but not a mint initializer helper.",
  mints: [] as Array<{
    trancheId: string;
    mint: string;
    signature: string;
    extensions: string[];
  }>,
};

for (const mintPlan of plans) {
  const mint = Keypair.generate();
  const transaction = new Transaction().add(
    SystemProgram.createAccount({
      fromPubkey: payer.publicKey,
      newAccountPubkey: mint.publicKey,
      space: mintLen,
      lamports: lamportsPerMint,
      programId: TOKEN_2022_PROGRAM_ID,
    }),
    createInitializeTransferFeeConfigInstruction(
      mint.publicKey,
      payer.publicKey,
      payer.publicKey,
      mintPlan.extensions.transferFeeBasisPoints,
      BigInt(1_000_000_000_000),
      TOKEN_2022_PROGRAM_ID,
    ),
    createInitializeDefaultAccountStateInstruction(
      mint.publicKey,
      2,
      TOKEN_2022_PROGRAM_ID,
    ),
    createInitializeMintInstruction(
      mint.publicKey,
      mintPlan.decimals,
      payer.publicKey,
      payer.publicKey,
      TOKEN_2022_PROGRAM_ID,
    ),
  );

  const signature = await sendAndConfirmTransaction(connection, transaction, [payer, mint], {
    commitment: vaultConfig.network.commitment,
  });

  console.log(`${mintPlan.trancheId}Mint=${mint.publicKey.toBase58()}`);
  console.log(`${mintPlan.trancheId}Signature=${signature}`);
  console.log(`${mintPlan.trancheId}ConfidentialTransfer=blocked: installed @solana/spl-token package exposes the extension type but not a mint initializer helper`);

  receipt.mints.push({
    trancheId: mintPlan.trancheId,
    mint: mint.publicKey.toBase58(),
    signature,
    extensions: ["DefaultAccountState", "TransferFeeConfig"],
  });
}

mkdirSync("deployments", { recursive: true });
writeFileSync("deployments/devnet-latest.json", `${JSON.stringify(receipt, null, 2)}\n`);

console.log("wrote deployments/devnet-latest.json");
console.log("Record minted addresses and signatures in STATUS.md after confirming explorer state.");

export function parsePublicKey(value: string | null) {
  return value ? new PublicKey(value) : null;
}
