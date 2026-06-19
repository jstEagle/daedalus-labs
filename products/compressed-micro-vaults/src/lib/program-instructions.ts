import {
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  type Connection
} from "@solana/web3.js";
import { Buffer } from "buffer";
import { pocketVaultConfig } from "@/config";
import { getProgramId } from "@/lib/solana";
import { receiptHashBytes, type GoalVault } from "@/lib/vault";

const anchorDiscriminators = {
  initializePool: [95, 180, 10, 172, 84, 174, 232, 40],
  createGoal: [229, 63, 42, 239, 1, 226, 219, 196],
  queueDeposit: [2, 138, 166, 37, 238, 32, 81, 142],
  settleBatch: [22, 2, 21, 223, 225, 122, 163, 214],
  withdraw: [183, 18, 70, 156, 148, 109, 161, 34]
} as const;

export type VaultAccounts = {
  pool: PublicKey;
  goal: PublicKey;
};

export type ProgramDeploymentState = {
  deployed: boolean;
  reason: string;
};

export function getProgramDeploymentState(): ProgramDeploymentState {
  if (pocketVaultConfig.deployment.status !== "deployed") {
    return {
      deployed: false,
      reason: "The program identity is reconciled, but no devnet deployment signature has been recorded."
    };
  }

  return { deployed: true, reason: "Program is marked deployed in checked-in config." };
}

export function deriveVaultAccounts(owner: PublicKey, goal: GoalVault): VaultAccounts {
  const programId = getProgramId();
  const [pool] = PublicKey.findProgramAddressSync(
    [utf8("pool"), owner.toBuffer()],
    programId
  );
  const [goalAddress] = PublicKey.findProgramAddressSync(
    [utf8("goal"), pool.toBuffer(), owner.toBuffer(), receiptHashBytes(goal)],
    programId
  );

  return { pool, goal: goalAddress };
}

export async function buildCreateGoalTransaction(
  connection: Connection,
  owner: PublicKey,
  goal: GoalVault
): Promise<Transaction> {
  const accounts = deriveVaultAccounts(owner, goal);
  const transaction = new Transaction();
  const poolExists = await connection.getAccountInfo(accounts.pool, "confirmed");

  if (!poolExists) {
    transaction.add(initializePoolInstruction(owner, accounts.pool, pocketVaultConfig.feeBps));
  }

  transaction.add(createGoalInstruction(owner, accounts.pool, accounts.goal, goal));
  return prepareTransaction(connection, owner, transaction);
}

export async function buildGoalMutationTransaction(
  connection: Connection,
  owner: PublicKey,
  goal: GoalVault,
  action: "deposit" | "settle" | "withdraw",
  lamports = 0
): Promise<Transaction> {
  const accounts = deriveVaultAccounts(owner, goal);
  const instruction =
    action === "deposit"
      ? queueDepositInstruction(owner, accounts.pool, accounts.goal, lamports)
      : action === "withdraw"
        ? withdrawInstruction(owner, accounts.pool, accounts.goal, lamports)
        : settleBatchInstruction(owner, accounts.pool, accounts.goal);

  return prepareTransaction(connection, owner, new Transaction().add(instruction));
}

function initializePoolInstruction(authority: PublicKey, pool: PublicKey, feeBps: number): TransactionInstruction {
  return new TransactionInstruction({
    programId: getProgramId(),
    keys: [
      { pubkey: pool, isSigner: false, isWritable: true },
      { pubkey: authority, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false }
    ],
    data: instructionData(discriminator("initializePool"), u16(feeBps))
  });
}

function createGoalInstruction(owner: PublicKey, pool: PublicKey, goalAddress: PublicKey, goal: GoalVault): TransactionInstruction {
  return new TransactionInstruction({
    programId: getProgramId(),
    keys: [
      { pubkey: pool, isSigner: false, isWritable: true },
      { pubkey: goalAddress, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false }
    ],
    data: instructionData(
      discriminator("createGoal"),
      anchorString(goal.title),
      u64(goal.targetLamports),
      receiptHashBytes(goal)
    )
  });
}

function queueDepositInstruction(owner: PublicKey, pool: PublicKey, goal: PublicKey, lamports: number): TransactionInstruction {
  return mutateGoalInstruction("queueDeposit", owner, pool, goal, lamports);
}

function withdrawInstruction(owner: PublicKey, pool: PublicKey, goal: PublicKey, lamports: number): TransactionInstruction {
  return mutateGoalInstruction("withdraw", owner, pool, goal, lamports);
}

function settleBatchInstruction(authority: PublicKey, pool: PublicKey, goal: PublicKey): TransactionInstruction {
  return new TransactionInstruction({
    programId: getProgramId(),
    keys: [
      { pubkey: pool, isSigner: false, isWritable: true },
      { pubkey: goal, isSigner: false, isWritable: true },
      { pubkey: authority, isSigner: true, isWritable: false }
    ],
    data: instructionData(discriminator("settleBatch"))
  });
}

function mutateGoalInstruction(
  name: "queueDeposit" | "withdraw",
  owner: PublicKey,
  pool: PublicKey,
  goal: PublicKey,
  lamports: number
): TransactionInstruction {
  return new TransactionInstruction({
    programId: getProgramId(),
    keys: [
      { pubkey: pool, isSigner: false, isWritable: true },
      { pubkey: goal, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: true, isWritable: false }
    ],
    data: instructionData(discriminator(name), u64(lamports))
  });
}

async function prepareTransaction(connection: Connection, payer: PublicKey, transaction: Transaction): Promise<Transaction> {
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  transaction.feePayer = payer;
  transaction.recentBlockhash = blockhash;
  transaction.lastValidBlockHeight = lastValidBlockHeight;
  return transaction;
}

function discriminator(name: keyof typeof anchorDiscriminators): Uint8Array {
  return Uint8Array.from(anchorDiscriminators[name]);
}

function anchorString(value: string): Uint8Array {
  const encoded = utf8(value);
  return concatBytes(u32(encoded.length), encoded);
}

function utf8(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function u16(value: number): Uint8Array {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value, true);
  return bytes;
}

function u32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, true);
  return bytes;
}

function u64(value: number): Uint8Array {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error("Lamports must be a non-negative safe integer.");
  }
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, BigInt(value), true);
  return bytes;
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const output = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

function instructionData(...chunks: Uint8Array[]): Buffer {
  return Buffer.from(concatBytes(...chunks));
}
