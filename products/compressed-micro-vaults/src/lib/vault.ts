export type GoalStatus = "active" | "settling" | "closed";

export type GoalVault = {
  id: string;
  owner: string;
  title: string;
  targetLamports: number;
  depositedLamports: number;
  pendingDepositLamports: number;
  receiptId: string;
  status: GoalStatus;
  createdAt: string;
};

export type VaultLedger = {
  pooledLamports: number;
  pendingBatchLamports: number;
  goals: GoalVault[];
};

export type CreateGoalInput = {
  owner: string;
  title: string;
  targetLamports: number;
  now?: Date;
};

export function createGoal(input: CreateGoalInput): GoalVault {
  if (!input.owner.trim()) {
    throw new Error("Owner wallet is required.");
  }
  if (!input.title.trim()) {
    throw new Error("Goal title is required.");
  }
  if (!Number.isInteger(input.targetLamports) || input.targetLamports <= 0) {
    throw new Error("Goal target must be a positive lamport amount.");
  }

  const createdAt = input.now ?? new Date();
  const stableSeed = `${input.owner}:${input.title}:${createdAt.toISOString()}`;

  return {
    id: hashId("goal", stableSeed),
    owner: input.owner,
    title: input.title.trim(),
    targetLamports: input.targetLamports,
    depositedLamports: 0,
    pendingDepositLamports: 0,
    receiptId: hashId("receipt", stableSeed),
    status: "active",
    createdAt: createdAt.toISOString()
  };
}

export function receiptHashBytes(goal: GoalVault): Uint8Array {
  const seed = `${goal.owner}:${goal.id}:${goal.receiptId}:${goal.createdAt}`;
  const bytes = new Uint8Array(32);
  let hash = 2166136261;

  for (let index = 0; index < bytes.length; index += 1) {
    for (let seedIndex = 0; seedIndex < seed.length; seedIndex += 1) {
      hash ^= seed.charCodeAt(seedIndex) + index;
      hash = Math.imul(hash, 16777619);
    }
    bytes[index] = hash >>> 24;
  }

  return bytes;
}

export function depositToGoal(
  ledger: VaultLedger,
  goalId: string,
  lamports: number,
  minimumDepositLamports: number
): VaultLedger {
  if (!Number.isInteger(lamports) || lamports < minimumDepositLamports) {
    throw new Error(`Deposit must be at least ${minimumDepositLamports} lamports.`);
  }

  let found = false;
  const goals = ledger.goals.map((goal) => {
    if (goal.id !== goalId) return goal;
    if (goal.status !== "active") {
      throw new Error("This goal has pending settlement. Try again after the batch closes.");
    }
    found = true;
    return {
      ...goal,
      pendingDepositLamports: goal.pendingDepositLamports + lamports,
      status: "settling" as const
    };
  });

  if (!found) {
    throw new Error("Goal not found.");
  }

  return {
    goals,
    pooledLamports: ledger.pooledLamports,
    pendingBatchLamports: ledger.pendingBatchLamports + lamports
  };
}

export function settleBatch(ledger: VaultLedger): VaultLedger {
  const settlingLamports = ledger.goals.reduce(
    (sum, goal) => sum + (goal.status === "settling" ? goal.pendingDepositLamports : 0),
    0
  );
  if (settlingLamports <= 0) {
    throw new Error("This batch has no pending deposits to settle.");
  }
  if (ledger.pendingBatchLamports < settlingLamports) {
    throw new Error("Pending batch accounting is inconsistent.");
  }

  return {
    goals: ledger.goals.map((goal) =>
      goal.status === "settling"
        ? {
            ...goal,
            depositedLamports: goal.depositedLamports + goal.pendingDepositLamports,
            pendingDepositLamports: 0,
            status: "active"
          }
        : goal
    ),
    pooledLamports: ledger.pooledLamports + settlingLamports,
    pendingBatchLamports: ledger.pendingBatchLamports - settlingLamports
  };
}

export function withdrawFromGoal(ledger: VaultLedger, goalId: string, lamports: number): VaultLedger {
  if (!Number.isInteger(lamports) || lamports <= 0) {
    throw new Error("Withdrawal must be a positive lamport amount.");
  }

  let found = false;
  const goals = ledger.goals.map((goal) => {
    if (goal.id !== goalId) return goal;
    if (goal.status !== "active") {
      throw new Error("This goal has pending settlement. Try again after the batch closes.");
    }
    if (goal.depositedLamports < lamports) {
      throw new Error("Withdrawal exceeds available goal balance.");
    }
    if (ledger.pooledLamports < lamports) {
      throw new Error("Pooled vault balance is too low for this withdrawal.");
    }
    found = true;
    return { ...goal, depositedLamports: goal.depositedLamports - lamports };
  });

  if (!found) {
    throw new Error("Goal not found.");
  }

  return {
    goals,
    pooledLamports: ledger.pooledLamports - lamports,
    pendingBatchLamports: ledger.pendingBatchLamports
  };
}

export function progressPercent(goal: GoalVault): number {
  return Math.min(
    100,
    Math.round(((goal.depositedLamports + goal.pendingDepositLamports) / goal.targetLamports) * 100)
  );
}

export function lamportsToSol(lamports: number): string {
  return (lamports / 1_000_000_000).toLocaleString("en-US", {
    maximumFractionDigits: 4,
    minimumFractionDigits: 0
  });
}

export function parseSolToLamports(value: string): number {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,9})?$/.test(trimmed)) {
    throw new Error("Enter a positive SOL amount with up to 9 decimals.");
  }

  const [wholePart, fractionalPart = ""] = trimmed.split(".");
  const lamports = Number(wholePart) * 1_000_000_000 + Number(fractionalPart.padEnd(9, "0"));
  if (!Number.isSafeInteger(lamports) || lamports <= 0) {
    throw new Error("Enter a positive SOL amount.");
  }
  return lamports;
}

function hashId(prefix: string, value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${prefix}_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}
