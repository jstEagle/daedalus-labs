"use client";

import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useWallet } from "@solana/wallet-adapter-react";
import { ArrowDownToLine, ArrowUpFromLine, BadgeCheck, CircleAlert, Landmark, Plus, ReceiptText, ShieldCheck, Wallet } from "lucide-react";
import { FormEvent, useMemo, useState, type ReactNode } from "react";
import { pocketVaultConfig } from "@/config";
import { createReceiptAdapter, type CompressedReceipt } from "@/lib/compression-adapter";
import {
  buildCreateGoalTransaction,
  buildGoalMutationTransaction,
  getProgramDeploymentState
} from "@/lib/program-instructions";
import { createDevnetConnection } from "@/lib/solana";
import type { Transaction } from "@solana/web3.js";
import {
  createGoal,
  depositToGoal,
  lamportsToSol,
  parseSolToLamports,
  progressPercent,
  settleBatch,
  withdrawFromGoal,
  type GoalVault,
  type VaultLedger
} from "@/lib/vault";

const demoOwner = "DemoDevnetWallet1111111111111111111111111111";
type NoticeTone = "info" | "success" | "warning" | "error";
type PendingAction = "create" | "deposit" | "settle" | "withdraw" | null;

const initialGoals: GoalVault[] = [
  createGoal({
    owner: demoOwner,
    title: "Emergency cash",
    targetLamports: 2_000_000_000,
    now: new Date("2026-06-19T00:00:00.000Z")
  }),
  {
    ...createGoal({
      owner: demoOwner,
      title: "Trading bankroll",
      targetLamports: 5_000_000_000,
      now: new Date("2026-06-19T00:01:00.000Z")
    }),
    depositedLamports: 900_000_000
  }
];

export function PocketVaultApp() {
  const wallet = useWallet();
  const [ledger, setLedger] = useState<VaultLedger>({
    pooledLamports: 900_000_000,
    pendingBatchLamports: 0,
    goals: initialGoals
  });
  const [title, setTitle] = useState("Vacation");
  const [targetSol, setTargetSol] = useState("1.5");
  const [amountSol, setAmountSol] = useState("0.05");
  const [activeGoalId, setActiveGoalId] = useState(initialGoals[0]?.id ?? "");
  const [notice, setNotice] = useState<{ tone: NoticeTone; text: string }>({
    tone: "info",
    text: "Connect a Solana devnet wallet to bind new goals to your address. Demo mode keeps all balances in local app state."
  });
  const [lastReceipt, setLastReceipt] = useState<CompressedReceipt | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  const owner = wallet.publicKey?.toBase58() ?? demoOwner;
  const activeGoal = ledger.goals.find((goal) => goal.id === activeGoalId) ?? ledger.goals[0];
  const adapter = useMemo(() => createReceiptAdapter(), []);
  const connection = useMemo(() => createDevnetConnection(), []);
  const deploymentState = getProgramDeploymentState();
  const totalSaved = ledger.goals.reduce((sum, goal) => sum + goal.depositedLamports, 0);
  const selectedGoalBlocked = activeGoal?.status === "settling";
  const hasPendingBatch = ledger.pendingBatchLamports > 0;
  const walletLabel = wallet.connected && wallet.publicKey
    ? `${wallet.publicKey.toBase58().slice(0, 4)}...${wallet.publicKey.toBase58().slice(-4)}`
    : "Demo wallet";

  async function onCreateGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPendingAction("create");
    try {
      const goal = createGoal({
        owner,
        title,
        targetLamports: parseSolToLamports(targetSol)
      });
      const receipt = await adapter.mintGoalReceipt(goal);
      const signature = await maybeSendProgramTransaction(
        () => buildCreateGoalTransaction(connection, wallet.publicKey!, goal)
      );
      setLedger((current) => ({ ...current, goals: [goal, ...current.goals] }));
      setActiveGoalId(goal.id);
      setLastReceipt(receipt);
      setNotice({
        tone: signature ? "success" : deploymentState.deployed ? "success" : "warning",
        text: signature
          ? `Created ${goal.title}; wallet submitted program transaction ${signature}.`
          : `Created ${goal.title} locally and prepared ${receipt.adapter} receipt ${receipt.assetId}. Program signing is blocked until devnet deployment is recorded.`
      });
    } catch (error) {
      setNotice({ tone: "error", text: error instanceof Error ? error.message : "Unable to create goal." });
    } finally {
      setPendingAction(null);
    }
  }

  async function onDeposit() {
    if (!activeGoal) return;
    setPendingAction("deposit");
    try {
      const lamports = parseSolToLamports(amountSol);
      const signature = await maybeSendProgramTransaction(
        () => buildGoalMutationTransaction(connection, wallet.publicKey!, activeGoal, "deposit", lamports)
      );
      setLedger((current) =>
        depositToGoal(
          current,
          activeGoal.id,
          lamports,
          pocketVaultConfig.minimumDepositLamports
        )
      );
      setNotice({
        tone: signature ? "success" : deploymentState.deployed ? "success" : "warning",
        text: signature
          ? `Deposit queued on devnet in ${signature}. Settle the batch before adding more or withdrawing.`
          : "Deposit queued locally. Wallet-signed deposit instructions are ready but disabled until deployment is recorded."
      });
    } catch (error) {
      setNotice({ tone: "error", text: error instanceof Error ? error.message : "Unable to deposit." });
    } finally {
      setPendingAction(null);
    }
  }

  async function onWithdraw() {
    if (!activeGoal) return;
    setPendingAction("withdraw");
    try {
      const lamports = parseSolToLamports(amountSol);
      const signature = await maybeSendProgramTransaction(
        () => buildGoalMutationTransaction(connection, wallet.publicKey!, activeGoal, "withdraw", lamports)
      );
      setLedger((current) => withdrawFromGoal(current, activeGoal.id, lamports));
      setNotice({
        tone: signature ? "success" : deploymentState.deployed ? "success" : "warning",
        text: signature
          ? `Withdrawal submitted on devnet in ${signature}.`
          : "Withdrawal prepared locally. Wallet-signed withdrawal instructions are ready but disabled until deployment is recorded."
      });
    } catch (error) {
      setNotice({ tone: "error", text: error instanceof Error ? error.message : "Unable to withdraw." });
    } finally {
      setPendingAction(null);
    }
  }

  async function onSettle() {
    if (!activeGoal) return;
    setPendingAction("settle");
    try {
      const signature = await maybeSendProgramTransaction(
        () => buildGoalMutationTransaction(connection, wallet.publicKey!, activeGoal, "settle")
      );
      setLedger((current) => settleBatch(current));
      setNotice({
        tone: signature ? "success" : deploymentState.deployed ? "success" : "warning",
        text: signature
          ? `Batch closed on devnet in ${signature}.`
          : "Batch closed locally. Wallet-signed settlement instructions are ready but disabled until deployment is recorded."
      });
    } catch (error) {
      setNotice({ tone: "error", text: error instanceof Error ? error.message : "Unable to settle." });
    } finally {
      setPendingAction(null);
    }
  }

  async function maybeSendProgramTransaction(
    buildTransaction: () => Promise<Transaction>
  ): Promise<string | null> {
    if (!wallet.connected || !wallet.publicKey) return null;
    if (!deploymentState.deployed) return null;

    const transaction = await buildTransaction();
    return wallet.sendTransaction(transaction, connection);
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark" aria-label="PocketVault">
          <span className="safe-icon" />
          <span>PocketVault</span>
        </div>
        <WalletMultiButton />
      </header>

      <section className="hero-band">
        <div>
          <p className="eyebrow">Solana devnet micro-savings</p>
          <h1>Tiny goal vaults with compressed receipt paths.</h1>
          <p className="hero-copy">
            Create named savings goals, queue micro-deposits, and issue cNFT-style receipts while pooled vault accounting stays explicit.
          </p>
        </div>
        <div className="summary-strip" aria-label="Vault summary">
          <Metric label="Available" value={`${lamportsToSol(totalSaved)} SOL`} />
          <Metric label="Pending" value={`${lamportsToSol(ledger.pendingBatchLamports)} SOL`} />
          <Metric label="Goals" value={String(ledger.goals.length)} />
        </div>
      </section>

      <section className="state-strip" aria-label="Connection and adapter state">
        <StatePill icon={<Wallet size={16} />} label="Wallet" value={walletLabel} tone={wallet.connected ? "success" : "warning"} />
        <StatePill label="Cluster" value={pocketVaultConfig.cluster} tone="info" />
        <StatePill label="Receipt adapter" value={pocketVaultConfig.compression.mode} tone={pocketVaultConfig.compression.mode === "stub" ? "warning" : "success"} />
        <StatePill label="Program" value={`${pocketVaultConfig.programId.slice(0, 4)}...${pocketVaultConfig.programId.slice(-4)}`} tone="info" />
        <StatePill label="Signing" value={deploymentState.deployed ? "enabled" : "blocked"} tone={deploymentState.deployed ? "success" : "warning"} />
      </section>

      {!wallet.connected ? (
        <section className="wallet-callout" aria-label="Wallet connection status">
          <Wallet size={18} />
          <p>
            Wallet not connected. You can review the flow in demo mode, but goal creation, deposits, settlement, and withdrawals are simulated until a devnet wallet signs real transactions.
          </p>
        </section>
      ) : null}

      {wallet.connected && !deploymentState.deployed ? (
        <section className="wallet-callout" aria-label="Program signing status">
          <CircleAlert size={18} />
          <p>{deploymentState.reason} The app can prepare Anchor instructions, but it will not ask your wallet to sign undeployed program calls.</p>
        </section>
      ) : null}

      <section className="workbench">
        <div className="goal-list" aria-label="Goal vaults">
          {ledger.goals.length === 0 ? (
            <div className="empty-state">
              <ReceiptText size={24} />
              <h2>No goals yet</h2>
              <p>Create a goal to mint a receipt and start the batch deposit flow.</p>
            </div>
          ) : ledger.goals.map((goal) => (
            <button
              className={`goal-tile ${goal.id === activeGoal?.id ? "selected" : ""}`}
              key={goal.id}
              onClick={() => setActiveGoalId(goal.id)}
              type="button"
            >
              <span className="goal-tile-head">
                <span>{goal.title}</span>
                <span className={`status ${goal.status}`}>{goal.status}</span>
              </span>
              <span className="balance">{lamportsToSol(goal.depositedLamports)} SOL</span>
              {goal.pendingDepositLamports > 0 ? (
                <span className="pending-line">+ {lamportsToSol(goal.pendingDepositLamports)} SOL pending settlement</span>
              ) : (
                <span className="pending-line">Available now</span>
              )}
              <span className="progress-track">
                <span style={{ width: `${progressPercent(goal)}%` }} />
              </span>
              <span className="goal-meta">{progressPercent(goal)}% of {lamportsToSol(goal.targetLamports)} SOL</span>
            </button>
          ))}
        </div>

        <div className="control-panel">
          <form className="create-form" onSubmit={onCreateGoal}>
            <h2><Plus size={18} /> Create goal</h2>
            <label>
              <span>Goal name</span>
              <input aria-invalid={!title.trim()} value={title} onChange={(event) => setTitle(event.target.value)} />
            </label>
            <label>
              <span>Target SOL</span>
              <input inputMode="decimal" value={targetSol} onChange={(event) => setTargetSol(event.target.value)} />
            </label>
            <button className="primary-action" disabled={pendingAction !== null} type="submit">
              <ReceiptText size={18} /> {pendingAction === "create" ? "Preparing..." : "Goal receipt"}
            </button>
            <p className="helper-text">
              New goals use {wallet.connected ? "your connected devnet wallet" : "the demo wallet until you connect"}.
            </p>
          </form>

          <div className="action-box">
            <h2><Landmark size={18} /> Move funds</h2>
            {activeGoal ? (
              <p className="selected-goal">
                Selected: <strong>{activeGoal.title}</strong> with {lamportsToSol(activeGoal.depositedLamports)} SOL available
                {activeGoal.pendingDepositLamports > 0 ? ` and ${lamportsToSol(activeGoal.pendingDepositLamports)} SOL pending.` : "."}
              </p>
            ) : null}
            <label>
              <span>Amount SOL</span>
              <input inputMode="decimal" value={amountSol} onChange={(event) => setAmountSol(event.target.value)} />
            </label>
            <div className="button-row">
              <button disabled={!activeGoal || selectedGoalBlocked || pendingAction !== null} onClick={onDeposit} type="button">
                <ArrowDownToLine size={17} /> {pendingAction === "deposit" ? "Queueing..." : "Add to goal"}
              </button>
              <button disabled={!activeGoal || selectedGoalBlocked || pendingAction !== null} onClick={onWithdraw} type="button">
                <ArrowUpFromLine size={17} /> {pendingAction === "withdraw" ? "Preparing..." : "Withdraw"}
              </button>
              <button disabled={!hasPendingBatch || pendingAction !== null} onClick={onSettle} type="button">
                <BadgeCheck size={17} /> {pendingAction === "settle" ? "Settling..." : "Settle"}
              </button>
            </div>
            {selectedGoalBlocked ? (
              <p className="helper-text warning-text">
                This goal has pending settlement. Settle the batch before the next deposit or withdrawal.
              </p>
            ) : null}
          </div>

          <div className={`notice-box ${notice.tone}`} role={notice.tone === "error" ? "alert" : "status"}>
            <CircleAlert size={18} />
            <p>{notice.text}</p>
          </div>

          <div className="receipt-box">
            <h2><ShieldCheck size={18} /> Adapter path</h2>
            <p>
              Current mode is <strong>{pocketVaultConfig.compression.mode}</strong>. The UI records a deterministic receipt id locally; it is not a live cNFT mint until a funded Bubblegum tree address, wallet-signed mint instructions, and proof calls are configured.
            </p>
            {lastReceipt ? (
              <dl>
                <div><dt>Adapter</dt><dd>{lastReceipt.adapter}</dd></div>
                <div><dt>Asset</dt><dd>{lastReceipt.assetId}</dd></div>
                <div><dt>Tree</dt><dd>{lastReceipt.merkleTree}</dd></div>
                <div><dt>Proof</dt><dd>{lastReceipt.proofStatus}</dd></div>
              </dl>
            ) : null}
            <ol className="adapter-steps" aria-label="Production compression path">
              {(lastReceipt?.productionPath ?? [
                "Create a funded Bubblegum Merkle tree on devnet.",
                "Mint compressed goal receipts with wallet signatures.",
                "Verify receipts through the configured ZK Compression proof service."
              ]).map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function StatePill({ icon, label, value, tone }: { icon?: ReactNode; label: string; value: string; tone: NoticeTone }) {
  return (
    <div className={`state-pill ${tone}`}>
      {icon}
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
