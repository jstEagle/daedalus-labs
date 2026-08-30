"use client";

import Image from "next/image";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useWallet } from "@solana/wallet-adapter-react";
import gsap from "gsap";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  BadgeCheck,
  BookOpen,
  Boxes,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Clock3,
  Code2,
  FileText,
  Landmark,
  Layers3,
  LockKeyhole,
  Plus,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
  Wallet,
  Zap
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { pocketVaultConfig } from "@/config";
import { createReceiptAdapter, type CompressedReceipt } from "@/lib/compression-adapter";
import {
  buildCreateGoalTransaction,
  buildGoalMutationTransaction,
  getProgramDeploymentState
} from "@/lib/program-instructions";
import { createDevnetConnection, explorerAddressUrl } from "@/lib/solana";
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
import { Button } from "@/components/ui/button";
import { Card, Badge } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const demoOwner = "DemoDevnetWallet1111111111111111111111111111";
type NoticeTone = "info" | "success" | "warning" | "error";
type PendingAction = "create" | "deposit" | "settle" | "withdraw" | null;
type SectionId = "overview" | "dashboard" | "flows" | "compression" | "runbook" | "status";

const navItems: { id: SectionId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "dashboard", label: "Saver app" },
  { id: "flows", label: "Flows" },
  { id: "compression", label: "Compression" },
  { id: "runbook", label: "Runbook" },
  { id: "status", label: "Status" }
];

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
  },
  {
    ...createGoal({
      owner: demoOwner,
      title: "Rent buffer",
      targetLamports: 3_000_000_000,
      now: new Date("2026-06-19T00:02:00.000Z")
    }),
    depositedLamports: 300_000_000
  }
];

const launchChecks = [
  { label: "Next.js product surface", state: "Ready locally", tone: "success" },
  { label: "Solana wallet UX", state: "Devnet gated", tone: "warning" },
  { label: "Anchor program", state: "Builds, not deployed", tone: "warning" },
  { label: "Compression receipts", state: "Adapter stub", tone: "warning" },
  { label: "Audit status", state: "Blocked", tone: "error" }
] as const;

const runbookSteps = [
  "Verify deployer balance with npm run devnet:balance.",
  "Build with a devnet-compatible SBF toolchain.",
  "Deploy the reconciled program ID and record the transaction signature.",
  "Initialize the pool, create a receipt tree, and enable wallet signing in config.",
  "Run browser, contract, audit, and wallet-signed happy-path checks before launch."
];

export function PocketVaultApp() {
  const wallet = useWallet();
  const shellRef = useRef<HTMLElement | null>(null);
  const dashboardRef = useRef<HTMLDivElement | null>(null);
  const [activeSection, setActiveSection] = useState<SectionId>("overview");
  const [ledger, setLedger] = useState<VaultLedger>({
    pooledLamports: 1_200_000_000,
    pendingBatchLamports: 0,
    goals: initialGoals
  });
  const [title, setTitle] = useState("Creator fund");
  const [targetSol, setTargetSol] = useState("1.25");
  const [amountSol, setAmountSol] = useState("0.05");
  const [activeGoalId, setActiveGoalId] = useState(initialGoals[0]?.id ?? "");
  const [notice, setNotice] = useState<{ tone: NoticeTone; text: string }>({
    tone: "info",
    text: "Inspect the full product locally. Connect a devnet wallet to check balance; live program signing remains gated until deployment evidence is recorded."
  });
  const [lastReceipt, setLastReceipt] = useState<CompressedReceipt | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [walletBalance, setWalletBalance] = useState<{
    status: "idle" | "loading" | "ready" | "error";
    lamports: number | null;
    message: string;
  }>({
    status: "idle",
    lamports: null,
    message: "Connect to check devnet SOL"
  });

  const owner = wallet.publicKey?.toBase58() ?? demoOwner;
  const activeGoal = ledger.goals.find((goal) => goal.id === activeGoalId) ?? ledger.goals[0];
  const adapter = useMemo(() => createReceiptAdapter(), []);
  const connection = useMemo(() => createDevnetConnection(), []);
  const deploymentState = getProgramDeploymentState();
  const totalSaved = ledger.goals.reduce((sum, goal) => sum + goal.depositedLamports, 0);
  const totalTarget = ledger.goals.reduce((sum, goal) => sum + goal.targetLamports, 0);
  const selectedGoalBlocked = activeGoal?.status === "settling";
  const hasPendingBatch = ledger.pendingBatchLamports > 0;
  const walletLabel = wallet.connected && wallet.publicKey
    ? `${wallet.publicKey.toBase58().slice(0, 4)}...${wallet.publicKey.toBase58().slice(-4)}`
    : "Demo mode";
  const signingLabel = !wallet.connected ? "demo only" : deploymentState.deployed ? "enabled" : "deployment gated";

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-hero]", { y: 26, opacity: 0, duration: 0.75, ease: "power3.out", stagger: 0.08 });
      gsap.from("[data-nav]", { y: -12, opacity: 0, duration: 0.45, ease: "power2.out" });
      gsap.from("[data-orbit]", { scale: 0.94, opacity: 0, duration: 0.9, ease: "power3.out", delay: 0.12 });
    }, shellRef);
    return () => ctx.revert();
  }, []);

  useEffect(() => {
    if (!dashboardRef.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.fromTo(
      dashboardRef.current.querySelectorAll("[data-vault-tile]"),
      { y: 10, opacity: 0.72 },
      { y: 0, opacity: 1, duration: 0.34, ease: "power2.out", stagger: 0.035 }
    );
  }, [ledger.goals.length, activeGoalId, pendingAction]);

  useEffect(() => {
    let cancelled = false;

    async function refreshBalance() {
      if (!wallet.connected || !wallet.publicKey) {
        setWalletBalance({ status: "idle", lamports: null, message: "Connect to check devnet SOL" });
        return;
      }

      setWalletBalance({ status: "loading", lamports: null, message: "Checking devnet balance..." });
      try {
        const lamports = await connection.getBalance(wallet.publicKey, "confirmed");
        if (cancelled) return;
        setWalletBalance({ status: "ready", lamports, message: `${lamportsToSol(lamports)} SOL on devnet` });
      } catch {
        if (cancelled) return;
        setWalletBalance({
          status: "error",
          lamports: null,
          message: "Unable to check devnet balance"
        });
      }
    }

    void refreshBalance();
    return () => {
      cancelled = true;
    };
  }, [connection, wallet.connected, wallet.publicKey]);

  async function onCreateGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPendingAction("create");
    try {
      const goal = createGoal({ owner, title, targetLamports: parseSolToLamports(targetSol) });
      const receipt = await adapter.mintGoalReceipt(goal);
      const signature = await maybeSendProgramTransaction(() =>
        buildCreateGoalTransaction(connection, wallet.publicKey!, goal)
      );
      setLedger((current) => ({ ...current, goals: [goal, ...current.goals] }));
      setActiveGoalId(goal.id);
      setLastReceipt(receipt);
      setNotice({
        tone: signature ? "success" : wallet.connected ? "warning" : "info",
        text: describeLocalAction(
          wallet.connected,
          signature,
          `Created ${goal.title}; wallet submitted program transaction ${signature}.`,
          `Created ${goal.title} with ${receipt.adapter} receipt ${receipt.assetId}.`
        )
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
      const signature = await maybeSendProgramTransaction(() =>
        buildGoalMutationTransaction(connection, wallet.publicKey!, activeGoal, "deposit", lamports)
      );
      setLedger((current) => depositToGoal(current, activeGoal.id, lamports, pocketVaultConfig.minimumDepositLamports));
      setNotice({
        tone: signature ? "success" : wallet.connected ? "warning" : "info",
        text: describeLocalAction(
          wallet.connected,
          signature,
          `Deposit queued on devnet in ${signature}.`,
          "Deposit queued locally. Settle the batch before adding more or withdrawing."
        )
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
      const signature = await maybeSendProgramTransaction(() =>
        buildGoalMutationTransaction(connection, wallet.publicKey!, activeGoal, "withdraw", lamports)
      );
      setLedger((current) => withdrawFromGoal(current, activeGoal.id, lamports));
      setNotice({
        tone: signature ? "success" : wallet.connected ? "warning" : "info",
        text: describeLocalAction(wallet.connected, signature, `Withdrawal submitted on devnet in ${signature}.`, "Withdrawal completed locally.")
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
      const signature = await maybeSendProgramTransaction(() =>
        buildGoalMutationTransaction(connection, wallet.publicKey!, activeGoal, "settle")
      );
      setLedger((current) => settleBatch(current));
      setNotice({
        tone: signature ? "success" : wallet.connected ? "warning" : "info",
        text: describeLocalAction(wallet.connected, signature, `Batch closed on devnet in ${signature}.`, "Batch closed locally.")
      });
    } catch (error) {
      setNotice({ tone: "error", text: error instanceof Error ? error.message : "Unable to settle." });
    } finally {
      setPendingAction(null);
    }
  }

  async function maybeSendProgramTransaction(buildTransaction: () => Promise<Transaction>): Promise<string | null> {
    if (!wallet.connected || !wallet.publicKey) return null;
    if (!deploymentState.deployed) return null;
    const transaction = await buildTransaction();
    return wallet.sendTransaction(transaction, connection);
  }

  function selectSection(section: SectionId) {
    setActiveSection(section);
    document.getElementById(section)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <main ref={shellRef} className="min-h-screen overflow-hidden">
      <header data-nav className="sticky top-0 z-40 border-b border-[var(--line)] bg-[rgba(10,9,7,0.82)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <button className="flex items-center gap-3 text-left" onClick={() => selectSection("overview")} type="button">
            <span className="grid size-10 place-items-center rounded-[14px] bg-[#1f1c17] text-[var(--gold)] shadow-lg">
              <LockKeyhole size={19} />
            </span>
            <span>
              <span className="block text-sm font-black text-[var(--ink)]">PocketVault</span>
              <span className="block text-xs font-semibold text-[var(--muted)]">Compressed micro-vaults</span>
            </span>
          </button>
          <nav className="hidden items-center gap-1 rounded-full border border-[var(--line)] bg-[#15130f]/72 p-1 lg:flex">
            {navItems.map((item) => (
              <button
                className={cn(
                  "rounded-full px-3 py-2 text-xs font-bold transition",
                  activeSection === item.id ? "bg-gradient-to-r from-[var(--gold)] to-[#f0a92a] text-[#1a1408] shadow-[0_8px_22px_-12px_rgba(244,183,64,0.9)]" : "text-[var(--muted)] hover:bg-[var(--mint)] hover:text-[var(--ink)]"
                )}
                key={item.id}
                onClick={() => selectSection(item.id)}
                type="button"
              >
                {item.label}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Badge className="hidden border-[rgba(27,127,107,0.28)] bg-[var(--mint)] text-[var(--teal-deep)] md:inline-flex">
              {pocketVaultConfig.cluster}
            </Badge>
            <WalletMultiButton />
          </div>
        </div>
      </header>

      <section id="overview" className="pv-grid relative mx-auto grid max-w-7xl gap-10 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[0.95fr_1.05fr] lg:px-8 lg:pb-24 lg:pt-18">
        <div className="relative z-10 self-center">
          <Badge data-hero className="mb-5 border-[rgba(244,183,64,0.45)] bg-[var(--surface)] text-[var(--ink)]">
            <Sparkles size={14} /> Launch candidate surface
          </Badge>
          <h1 data-hero className="max-w-3xl font-serif text-5xl font-black leading-[0.96] text-[var(--ink)] sm:text-6xl lg:text-7xl">
            Consumer savings vaults for tiny balances that still deserve serious rails.
          </h1>
          <p data-hero className="mt-6 max-w-2xl text-lg leading-8 text-[var(--ink-soft)]">
            PocketVault turns spare-change deposits into named Solana goals, compressed receipt paths, and pooled accounting that can graduate from local inspection to devnet signing when deployment evidence is ready.
          </p>
          <div data-hero className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button size="lg" onClick={() => selectSection("dashboard")}>
              Open saver app <ArrowRight size={18} />
            </Button>
            <Button size="lg" variant="soft" onClick={() => selectSection("runbook")}>
              Review launch runbook
            </Button>
          </div>
          <div data-hero className="mt-8 grid gap-3 sm:grid-cols-3">
            <HeroMetric label="Saved locally" value={`${lamportsToSol(totalSaved)} / ${lamportsToSol(totalTarget)} SOL`} />
            <HeroMetric label="Receipt mode" value={pocketVaultConfig.compression.mode} />
            <HeroMetric label="Signing" value={signingLabel} />
          </div>
        </div>

        <div data-orbit className="relative min-h-[520px]">
          <div className="absolute inset-0 rounded-[34px] border border-white/12 bg-[#15130f]/42 shadow-[0_34px_100px_rgba(23,52,58,0.14)]" />
          <Image
            alt="PocketVault compressed vault system diagram"
            className="absolute inset-5 h-[calc(100%-40px)] w-[calc(100%-40px)] rounded-[28px] object-cover"
            height={820}
            priority
            src="/pocketvault-vault-system.svg"
            width={1200}
          />
          <Card className="absolute bottom-8 left-8 right-8 grid gap-3 p-4 sm:left-auto sm:w-80">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase text-[var(--muted)]">Next batch</span>
              <Badge className="bg-[var(--mint)] text-[var(--teal-deep)]">900 sec</Badge>
            </div>
            <div className="h-2 rounded-full bg-[var(--mint)]">
              <div className="h-2 w-2/3 rounded-full bg-[var(--gold)]" />
            </div>
            <p className="text-sm font-semibold text-[var(--ink)]">Deposits queue first, then settle into available pooled balances.</p>
          </Card>
        </div>
      </section>

      <section id="dashboard" ref={dashboardRef} className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Saver dashboard"
          title="A complete inspectable app surface, even before live deployment."
          copy="Create goals, mint receipt stubs, queue deposits, settle batches, withdraw settled funds, and inspect deployment gates from one cockpit."
        />

        <div className="mt-8 grid gap-4 lg:grid-cols-6">
          <StatusPill icon={<Wallet size={16} />} label="Wallet" value={walletLabel} tone={wallet.connected ? "success" : "warning"} />
          <StatusPill icon={<Landmark size={16} />} label="Devnet SOL" value={walletBalance.message} tone={walletBalanceTone(walletBalance.status, walletBalance.lamports)} />
          <StatusPill icon={<Boxes size={16} />} label="Program" value={`${pocketVaultConfig.programId.slice(0, 4)}...${pocketVaultConfig.programId.slice(-4)}`} tone="info" />
          <StatusPill icon={<ReceiptText size={16} />} label="Adapter" value={pocketVaultConfig.compression.mode} tone="warning" />
          <StatusPill icon={<ShieldCheck size={16} />} label="Signing" value={signingLabel} tone={deploymentState.deployed ? "success" : "warning"} />
          <StatusPill icon={<Clock3 size={16} />} label="Pending" value={`${lamportsToSol(ledger.pendingBatchLamports)} SOL`} tone={hasPendingBatch ? "warning" : "success"} />
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_430px]">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {ledger.goals.map((goal) => (
              <button
                className={cn(
                  "group grid min-h-[245px] gap-5 rounded-[22px] border bg-[#15130f]/82 p-5 text-left shadow-[0_24px_80px_rgba(24,45,48,0.08)] transition hover:-translate-y-1 hover:border-[var(--teal)]",
                  goal.id === activeGoal?.id ? "border-[var(--teal)] ring-2 ring-[var(--focus)]" : "border-[var(--line)]"
                )}
                data-vault-tile
                key={goal.id}
                onClick={() => setActiveGoalId(goal.id)}
                type="button"
              >
                <span className="flex items-start justify-between gap-3">
                  <span>
                    <span className="block text-xl font-black text-[var(--ink)]">{goal.title}</span>
                    <span className="mt-1 block text-sm font-semibold text-[var(--muted)]">{goal.receiptId}</span>
                  </span>
                  <Badge className={cn(goal.status === "settling" ? "border-[rgba(183,110,0,0.35)] text-[var(--warning)]" : "border-[rgba(18,128,92,0.35)] text-[var(--success)]")}>
                    {goal.status}
                  </Badge>
                </span>
                <span>
                  <span className="block font-mono text-4xl font-black tracking-[-0.03em] text-[var(--ink)]">{lamportsToSol(goal.depositedLamports)} SOL</span>
                  <span className="mt-1 block text-sm font-semibold text-[var(--muted)]">
                    {goal.pendingDepositLamports > 0 ? `${lamportsToSol(goal.pendingDepositLamports)} SOL pending settlement` : "Available now"}
                  </span>
                </span>
                <span>
                  <span className="block h-3 overflow-hidden rounded-full bg-[var(--mint)]">
                    <span className="block h-full rounded-full bg-[var(--gold)] transition-all" style={{ width: `${progressPercent(goal)}%` }} />
                  </span>
                  <span className="mt-2 flex justify-between text-xs font-bold text-[var(--muted)]">
                    <span>{progressPercent(goal)}% funded</span>
                    <span>{lamportsToSol(goal.targetLamports)} SOL target</span>
                  </span>
                </span>
              </button>
            ))}
          </div>

          <Card className="grid gap-5 p-5">
            <div>
              <Badge className="mb-3 bg-[var(--mint)] text-[var(--teal-deep)]">Control room</Badge>
              <h2 className="text-2xl font-black">Create and move funds</h2>
              <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                Local state lets the full journey be inspected now; wallet signatures are refused until config marks a real devnet deployment.
              </p>
            </div>

            <form className="grid gap-3 rounded-[18px] bg-[var(--paper)] p-4" onSubmit={onCreateGoal}>
              <label className="grid gap-2 text-xs font-black uppercase text-[var(--muted)]">
                Goal name
                <Input aria-invalid={!title.trim()} value={title} onChange={(event) => setTitle(event.target.value)} />
              </label>
              <label className="grid gap-2 text-xs font-black uppercase text-[var(--muted)]">
                Target SOL
                <Input inputMode="decimal" value={targetSol} onChange={(event) => setTargetSol(event.target.value)} />
              </label>
              <Button disabled={pendingAction !== null} type="submit">
                <Plus size={17} /> {pendingAction === "create" ? "Preparing receipt..." : "Create goal receipt"}
              </Button>
            </form>

            <div className="grid gap-3 rounded-[18px] border border-[var(--line)] bg-[var(--surface)] p-4">
              <p className="text-sm leading-6 text-[var(--muted)]">
                Selected: <strong className="text-[var(--ink)]">{activeGoal?.title ?? "No goal"}</strong>
                {activeGoal ? ` with ${lamportsToSol(activeGoal.depositedLamports)} SOL available.` : "."}
              </p>
              <label className="grid gap-2 text-xs font-black uppercase text-[var(--muted)]">
                Amount SOL
                <Input inputMode="decimal" value={amountSol} onChange={(event) => setAmountSol(event.target.value)} />
              </label>
              <div className="grid gap-2 sm:grid-cols-3">
                <Button disabled={!activeGoal || selectedGoalBlocked || pendingAction !== null} onClick={onDeposit} type="button" variant="soft">
                  <ArrowDownToLine size={16} /> Add
                </Button>
                <Button disabled={!activeGoal || selectedGoalBlocked || pendingAction !== null} onClick={onWithdraw} type="button" variant="soft">
                  <ArrowUpFromLine size={16} /> Withdraw
                </Button>
                <Button disabled={!hasPendingBatch || pendingAction !== null} onClick={onSettle} type="button" variant="coral">
                  <BadgeCheck size={16} /> Settle
                </Button>
              </div>
              {selectedGoalBlocked ? (
                <p className="rounded-[14px] bg-[rgba(244,183,64,0.18)] p-3 text-sm font-semibold text-[var(--warning)]">
                  This goal has pending settlement. Settle the batch before the next deposit or withdrawal.
                </p>
              ) : null}
            </div>

            <Notice tone={notice.tone}>{notice.text}</Notice>
          </Card>
        </div>
      </section>

      <section id="flows" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Lifecycle"
          title="The product journey is modeled as a clear vault lifecycle."
          copy="Each transition has explicit state, copy, disabled controls, and local verification coverage."
        />
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <LifecycleCard icon={<Plus />} title="Create" copy="Name the goal, set a SOL target, derive a goal id, and mint a deterministic receipt stub." active={pendingAction === "create"} />
          <LifecycleCard icon={<ArrowDownToLine />} title="Deposit" copy="Queue a micro-deposit and mark the goal settling until the batch closes." active={pendingAction === "deposit"} />
          <LifecycleCard icon={<RefreshCw />} title="Settle" copy="Move pending deposits into pooled available accounting with no silent no-op path." active={pendingAction === "settle"} />
          <LifecycleCard icon={<ArrowUpFromLine />} title="Withdraw" copy="Release only settled balances and surface insufficient-pool failures clearly." active={pendingAction === "withdraw"} />
        </div>
      </section>

      <section id="compression" className="mx-auto grid max-w-7xl gap-6 px-4 py-12 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:px-8">
        <Card className="receipt-lattice p-6">
          <Badge className="mb-5 bg-[#15130f]/80 text-[var(--ink)]"><Layers3 size={14} /> Compression adapter</Badge>
          <h2 className="text-3xl font-black">Stubbed where honest, specific where production needs work.</h2>
          <p className="mt-4 text-sm leading-6 text-[var(--ink-soft)]">
            The app defaults to deterministic receipts so the whole product can be inspected locally. Bubblegum and ZK Compression remain explicit adapter paths until funded tree addresses and proof infrastructure are recorded in config.
          </p>
          {lastReceipt ? (
            <dl className="mt-6 grid gap-3 text-sm">
              <KeyValue label="Adapter" value={lastReceipt.adapter} />
              <KeyValue label="Asset" value={lastReceipt.assetId} />
              <KeyValue label="Merkle tree" value={lastReceipt.merkleTree} />
              <KeyValue label="Proof" value={lastReceipt.proofStatus} />
            </dl>
          ) : (
            <Notice tone="info">Create a new goal to inspect the generated compressed receipt path.</Notice>
          )}
        </Card>
        <div className="grid gap-4 md:grid-cols-2">
          {[
            ["Bubblegum tree", pocketVaultConfig.compression.merkleTreeAddress ?? "not configured"],
            ["Compression API", pocketVaultConfig.compression.zkCompressionApiBaseUrl],
            ["Program ID", pocketVaultConfig.programId],
            ["Stablecoin mint", pocketVaultConfig.stablecoinMint]
          ].map(([label, value]) => (
            <Card className="grid gap-3 p-5" key={label}>
              <span className="text-xs font-black uppercase text-[var(--muted)]">{label}</span>
              <span className="break-all font-mono text-sm font-bold text-[var(--ink)]">{value}</span>
            </Card>
          ))}
        </div>
      </section>

      <section id="runbook" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Docs and runbook"
          title="Launch work is visible in-product, not buried in a note."
          copy="Operators can see what must happen before config flips from local inspection to live devnet signing."
        />
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_0.8fr]">
          <Card className="p-6">
            <h3 className="mb-5 flex items-center gap-2 text-2xl font-black"><TerminalSquare size={22} /> Devnet deployment runbook</h3>
            <ol className="grid gap-3">
              {runbookSteps.map((step, index) => (
                <li className="flex gap-3 rounded-[16px] border border-[var(--line)] bg-[#15130f]/72 p-4" key={step}>
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#1f1c17] text-xs font-black text-white">{index + 1}</span>
                  <span className="text-sm font-semibold leading-6 text-[var(--ink-soft)]">{step}</span>
                </li>
              ))}
            </ol>
          </Card>
          <Card className="grid gap-4 p-6">
            <InfoLink icon={<BookOpen />} title="README" copy="Local setup, commands, configuration ownership, and deployment flow." />
            <InfoLink icon={<FileText />} title="STATUS.md" copy="Current verification, blockers, devnet evidence, and remaining launch gaps." />
            <InfoLink icon={<Code2 />} title="Config" copy="Non-secret RPC, program, deployment, and compression values stay in checked-in config." />
          </Card>
        </div>
      </section>

      <section id="status" className="mx-auto max-w-7xl px-4 pb-20 pt-12 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Deployment status"
          title="Launch readiness is explicit and conservative."
          copy="The UI is polished for review, but it does not claim live testnet or mainnet behavior before real deployment proof exists."
        />
        <div className="mt-8 grid gap-4 lg:grid-cols-5">
          {launchChecks.map((item) => (
            <Card className="grid gap-4 p-5" key={item.label}>
              <StatusIcon tone={item.tone} />
              <span className="text-sm font-black text-[var(--ink)]">{item.label}</span>
              <span className="text-sm font-semibold text-[var(--muted)]">{item.state}</span>
            </Card>
          ))}
        </div>
        <Card className="mt-6 grid gap-4 p-6 lg:grid-cols-[1fr_auto]">
          <div>
            <h3 className="text-xl font-black">Current program</h3>
            <p className="mt-2 break-all font-mono text-sm font-semibold text-[var(--muted)]">{pocketVaultConfig.programId}</p>
          </div>
          <a className="inline-flex items-center gap-2 self-center text-sm font-black text-[var(--teal-deep)]" href={explorerAddressUrl(pocketVaultConfig.programId)} rel="noreferrer" target="_blank">
            View explorer <ChevronRight size={16} />
          </a>
        </Card>
      </section>
    </main>
  );
}

function HeroMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[18px] border border-white/12 bg-[#15130f]/68 p-4 shadow-[0_16px_48px_rgba(23,52,58,0.08)]">
      <span className="block text-xs font-black uppercase text-[var(--muted)]">{label}</span>
      <strong className="mt-2 block break-words font-mono text-xl text-[var(--ink)]">{value}</strong>
    </div>
  );
}

function SectionHeader({ eyebrow, title, copy }: { eyebrow: string; title: string; copy: string }) {
  return (
    <div className="max-w-3xl">
      <Badge className="mb-4 bg-[var(--surface)] text-[var(--teal-deep)]">{eyebrow}</Badge>
      <h2 className="font-serif text-4xl font-black leading-tight text-[var(--ink)] md:text-5xl">{title}</h2>
      <p className="mt-4 text-base leading-7 text-[var(--ink-soft)]">{copy}</p>
    </div>
  );
}

function StatusPill({ icon, label, value, tone }: { icon: ReactNode; label: string; value: string; tone: NoticeTone }) {
  return (
    <Card className={cn("min-h-[96px] p-4", toneBorder(tone))}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-[var(--muted)]">{icon}</span>
        <span className={cn("size-2 rounded-full", toneDot(tone))} />
      </div>
      <span className="block text-xs font-black uppercase text-[var(--muted)]">{label}</span>
      <strong className="mt-1 block break-words text-sm text-[var(--ink)]">{value}</strong>
    </Card>
  );
}

function LifecycleCard({ icon, title, copy, active }: { icon: ReactNode; title: string; copy: string; active: boolean }) {
  return (
    <Card className={cn("grid gap-4 p-5 transition", active ? "scale-[1.02] border-[var(--coral)]" : "")}>
      <span className="grid size-12 place-items-center rounded-[16px] bg-[var(--mint)] text-[var(--teal-deep)]">{icon}</span>
      <h3 className="text-xl font-black">{title}</h3>
      <p className="text-sm leading-6 text-[var(--muted)]">{copy}</p>
    </Card>
  );
}

function Notice({ tone, children }: { tone: NoticeTone; children: ReactNode }) {
  return (
    <div className={cn("flex gap-3 rounded-[16px] border p-4 text-sm font-semibold leading-6", noticeClasses(tone))} role={tone === "error" ? "alert" : "status"}>
      <CircleAlert className="mt-0.5 shrink-0" size={18} />
      <p>{children}</p>
    </div>
  );
}

function KeyValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 rounded-[14px] bg-[#15130f]/74 p-3">
      <dt className="text-xs font-black uppercase text-[var(--muted)]">{label}</dt>
      <dd className="break-all font-mono font-bold text-[var(--ink)]">{value}</dd>
    </div>
  );
}

function InfoLink({ icon, title, copy }: { icon: ReactNode; title: string; copy: string }) {
  return (
    <div className="flex gap-4 rounded-[18px] border border-[var(--line)] bg-[#15130f]/72 p-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-[#1f1c17] text-white">{icon}</span>
      <span>
        <strong className="block text-sm font-black">{title}</strong>
        <span className="mt-1 block text-sm leading-6 text-[var(--muted)]">{copy}</span>
      </span>
    </div>
  );
}

function StatusIcon({ tone }: { tone: "success" | "warning" | "error" }) {
  const icon = tone === "success" ? <CheckCircle2 size={22} /> : tone === "warning" ? <CircleAlert size={22} /> : <Zap size={22} />;
  return <span className={cn("grid size-12 place-items-center rounded-[16px]", tone === "success" ? "bg-[rgba(18,128,92,0.12)] text-[var(--success)]" : tone === "warning" ? "bg-[rgba(244,183,64,0.18)] text-[var(--warning)]" : "bg-[rgba(195,58,50,0.12)] text-[var(--danger)]")}>{icon}</span>;
}

function describeLocalAction(walletConnected: boolean, signature: string | null, signedText: string, localText: string): string {
  if (signature) return signedText;
  if (!walletConnected) return `${localText} Connect a devnet wallet to prepare live program transactions.`;
  return `${localText} Program signing is blocked until a devnet deployment is recorded.`;
}

function walletBalanceTone(status: "idle" | "loading" | "ready" | "error", lamports: number | null): NoticeTone {
  if (status === "error") return "error";
  if (status === "ready" && lamports !== null && lamports > 0) return "success";
  if (status === "ready") return "warning";
  return "info";
}

function toneBorder(tone: NoticeTone) {
  return tone === "success"
    ? "border-[rgba(18,128,92,0.28)]"
    : tone === "warning"
      ? "border-[rgba(183,110,0,0.32)]"
      : tone === "error"
        ? "border-[rgba(195,58,50,0.32)]"
        : "border-[rgba(47,111,237,0.22)]";
}

function toneDot(tone: NoticeTone) {
  return tone === "success"
    ? "bg-[var(--success)]"
    : tone === "warning"
      ? "bg-[var(--warning)]"
      : tone === "error"
        ? "bg-[var(--danger)]"
        : "bg-[var(--blue)]";
}

function noticeClasses(tone: NoticeTone) {
  return tone === "success"
    ? "border-[rgba(18,128,92,0.28)] bg-[rgba(18,128,92,0.08)] text-[var(--success)]"
    : tone === "warning"
      ? "border-[rgba(183,110,0,0.28)] bg-[rgba(244,183,64,0.16)] text-[var(--warning)]"
      : tone === "error"
        ? "border-[rgba(195,58,50,0.28)] bg-[rgba(195,58,50,0.08)] text-[var(--danger)]"
        : "border-[rgba(47,111,237,0.22)] bg-[rgba(47,111,237,0.08)] text-[var(--blue)]";
}
