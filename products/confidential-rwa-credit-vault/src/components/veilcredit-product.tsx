"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Banknote,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  FileCheck2,
  FileText,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LockKeyhole,
  PauseCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  Wallet,
} from "lucide-react";
import gsap from "gsap";
import { useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type RefObject, type SetStateAction } from "react";
import { vaultConfig, type PoolAssetConfig } from "../../config/vault.config";
import {
  calculateWaterfall,
  evaluateTransferPolicy,
  formatMoney,
  formatPercent,
  getLaunchReadiness,
  getPoolSummary,
  getTransactionReadiness,
  mockCredentials,
  token2022MintPlan,
  trancheSnapshots,
} from "../../contracts/prototype/rwaVault";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Role = "investor" | "issuer" | "auditor" | "operator";
type SigningState = "idle" | "pending" | "success" | "error";
type RuntimeState = "loading" | "ready" | "error";

const roleMeta: Record<Role, { label: string; icon: ReactNode; summary: string }> = {
  investor: {
    label: "Investor",
    icon: <Banknote size={16} />,
    summary: "Credentialed subscription ticket, concentration checks, and confidential balance posture.",
  },
  issuer: {
    label: "Issuer",
    icon: <FileCheck2 size={16} />,
    summary: "Receivable intake, approval queue, tranche packaging, and mint-control readiness.",
  },
  auditor: {
    label: "Auditor",
    icon: <ShieldCheck size={16} />,
    summary: "Pool-level disclosure, document hashes, redacted balances, and attestation workflow.",
  },
  operator: {
    label: "Launch",
    icon: <LayoutDashboard size={16} />,
    summary: "Deployment evidence, runbook, unresolved blockers, and operational controls.",
  },
};

export function VeilCreditProduct() {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [activeRole, setActiveRole] = useState<Role>("investor");
  const [selectedWallet, setSelectedWallet] = useState(mockCredentials[0].wallet);
  const [selectedTranche, setSelectedTranche] = useState(vaultConfig.tranches[0].id);
  const [transferAmount, setTransferAmount] = useState(250_000);
  const [signingState, setSigningState] = useState<SigningState>("idle");
  const [signingMessage, setSigningMessage] = useState("No subscription intent staged.");
  const [slot, setSlot] = useState<number | null>(null);
  const [slotState, setSlotState] = useState<RuntimeState>("loading");
  const [issuerApprovals, setIssuerApprovals] = useState<Record<string, "queued" | "approved">>(
    Object.fromEntries(vaultConfig.assets.map((asset) => [asset.id, "queued"])),
  );
  const [auditorPublished, setAuditorPublished] = useState(false);
  const [policyPulse, setPolicyPulse] = useState(0);
  const heroRef = useRef<HTMLDivElement>(null);
  const rolePanelRef = useRef<HTMLDivElement>(null);
  const waterfallRef = useRef<HTMLDivElement>(null);
  const policyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from("[data-hero]", {
        autoAlpha: 0,
        y: 22,
        duration: 0.8,
        ease: "power3.out",
        stagger: 0.08,
      });
      gsap.from("[data-ledger-row]", {
        autoAlpha: 0,
        x: 18,
        duration: 0.7,
        ease: "power2.out",
        stagger: 0.06,
        delay: 0.2,
      });
    }, heroRef);
    return () => ctx.revert();
  }, []);

  useEffect(() => {
    if (!rolePanelRef.current) return;
    gsap.fromTo(
      rolePanelRef.current,
      { autoAlpha: 0, y: 12 },
      { autoAlpha: 1, y: 0, duration: 0.35, ease: "power2.out" },
    );
  }, [activeRole]);

  useEffect(() => {
    if (!waterfallRef.current) return;
    gsap.fromTo(
      waterfallRef.current.querySelectorAll("[data-waterfall-step]"),
      { scaleX: 0.86, autoAlpha: 0 },
      { scaleX: 1, autoAlpha: 1, duration: 0.35, stagger: 0.05, ease: "power2.out", transformOrigin: "left center" },
    );
  }, [transferAmount]);

  useEffect(() => {
    if (!policyRef.current) return;
    gsap.fromTo(policyRef.current, { borderColor: "#d8d1c4" }, { borderColor: "#2daa7d", duration: 0.2, yoyo: true, repeat: 1 });
  }, [policyPulse]);

  useEffect(() => {
    let active = true;
    setSlotState("loading");
    connection
      .getSlot()
      .then((value) => {
        if (!active) return;
        setSlot(value);
        setSlotState("ready");
      })
      .catch(() => {
        if (!active) return;
        setSlot(null);
        setSlotState("error");
      });
    return () => {
      active = false;
    };
  }, [connection]);

  const pool = getPoolSummary(vaultConfig);
  const waterfall = calculateWaterfall(vaultConfig.repaymentScenario);
  const readiness = getLaunchReadiness(vaultConfig);
  const transactionReadiness = getTransactionReadiness(vaultConfig);
  const mintPlan = token2022MintPlan(vaultConfig);
  const tranches = trancheSnapshots(vaultConfig);
  const selectedCredential = useMemo(
    () => mockCredentials.find((credential) => credential.wallet === selectedWallet) ?? mockCredentials[0],
    [selectedWallet],
  );
  const selectedTrancheConfig = vaultConfig.tranches.find((tranche) => tranche.id === selectedTranche);
  const transferDecision = evaluateTransferPolicy({
    amountUsd: transferAmount,
    trancheId: selectedTranche,
    investor: selectedCredential,
    config: vaultConfig,
  });
  const pendingAssets = Object.values(issuerApprovals).filter((status) => status === "queued").length;
  const approvedAssets = vaultConfig.assets.length - pendingAssets;
  const walletLabel = wallet.connected
    ? `${wallet.publicKey?.toBase58().slice(0, 4)}...${wallet.publicKey?.toBase58().slice(-4)}`
    : wallet.connecting
      ? "Connecting"
      : "Disconnected";
  const canSignIntent = wallet.connected && transferDecision.allowed && signingState !== "pending";
  const launchTone = transactionReadiness.canSubmitDevnetTransaction ? "success" : "warning";

  async function signSubscriptionIntent() {
    if (!canSignIntent) return;
    setSigningState("pending");
    setSigningMessage("Waiting for wallet signature...");

    try {
      if (!wallet.signMessage) {
        throw new Error("Connected wallet does not expose message signing in this browser.");
      }
      const message = new TextEncoder().encode(
        `VeilCredit ${vaultConfig.pool.id} ${selectedTranche} ${transferAmount} confidential-subscription-intent`,
      );
      const signature = await wallet.signMessage(message);
      setSigningState("success");
      setSigningMessage(`Intent staged with ${signature.length}-byte wallet signature. Devnet submission remains launch-gated.`);
    } catch (error) {
      setSigningState("error");
      setSigningMessage(error instanceof Error ? error.message : "Wallet signature failed.");
    }
  }

  function selectRole(role: Role) {
    setActiveRole(role);
    setPolicyPulse((value) => value + 1);
  }

  return (
    <main className="min-h-screen">
      <nav className="sticky top-0 z-40 border-b border-[var(--vc-border)] bg-[rgba(8,12,10,0.85)] px-4 backdrop-blur md:px-8">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 py-3">
          <a className="flex items-center gap-3" href="#top" aria-label="VeilCredit home">
            <span className="flex h-9 w-9 items-center justify-center rounded-[9px] bg-gradient-to-br from-[#34d399] to-[#0f9d6b] text-[#06140e] shadow-[0_0_20px_-4px_rgba(52,211,153,0.8)]">
              <FileText size={18} />
            </span>
            <span className="font-serif text-xl font-semibold tracking-tight bg-gradient-to-r from-white via-[#eef5ef] to-[var(--vc-gold)] bg-clip-text text-transparent">VeilCredit</span>
          </a>
          <div className="hidden items-center gap-1 rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-surface)] p-1 lg:flex">
            {[
              ["Overview", "#overview"],
              ["Workspace", "#workspace"],
              ["Waterfall", "#waterfall"],
              ["Runbook", "#runbook"],
              ["Status", "#status"],
            ].map(([label, href]) => (
              <a className="rounded-[3px] px-3 py-2 text-sm font-semibold text-[var(--vc-muted)] transition-colors hover:bg-[var(--vc-inset)] hover:text-[var(--vc-text)]" href={href} key={href}>
                {label}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={launchTone}>{transactionReadiness.canSubmitDevnetTransaction ? "Devnet ready" : "Prototype gated"}</Badge>
            <WalletMultiButton />
          </div>
        </div>
      </nav>

      <section className="hero-scene relative overflow-hidden border-b border-[var(--vc-border)] text-white" id="top" ref={heroRef}>
        <div className="absolute inset-0 data-grid opacity-30" />
        <div className="mx-auto grid max-w-[1500px] gap-10 px-4 py-16 md:px-8 md:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:items-end">
          <div className="relative z-10">
            <Badge className="mb-5 border-white/30 bg-white/12 text-white" data-hero>
              Solana Token-2022 private credit
            </Badge>
            <h1 className="max-w-4xl font-serif text-5xl font-semibold leading-[0.98] tracking-normal text-white md:text-7xl" data-hero>
              Confidential receivables, controlled disclosure, and onchain transfer policy.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-white/90" data-hero>
              A launch-candidate workspace for permissioned RWA vault issuance: investor onboarding,
              issuer controls, auditor packets, Token-2022 mint evidence, and deterministic repayment waterfalls.
            </p>
            <div className="mt-8 flex flex-wrap gap-3" data-hero>
              <Button size="lg" onClick={() => document.getElementById("workspace")?.scrollIntoView({ behavior: "smooth" })}>
                Open product workspace <ArrowRight size={17} />
              </Button>
              <Button className="border-white/30 bg-white/10 text-white hover:bg-white/18" size="lg" variant="secondary" onClick={() => document.getElementById("runbook")?.scrollIntoView({ behavior: "smooth" })}>
                Read launch runbook <BookOpen size={17} />
              </Button>
            </div>
          </div>

          <div className="relative z-10 rounded-[6px] border border-white/28 bg-[#0d1411]/92 p-4 text-[var(--vc-text)] ledger-shadow" data-hero>
            <div className="mb-4 flex items-center justify-between border-b border-[var(--vc-border)] pb-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Live vault file</p>
                <h2 className="mt-1 text-xl font-semibold">{vaultConfig.pool.id}</h2>
              </div>
              <Badge tone="success">Mints recorded</Badge>
            </div>
            <div className="grid gap-2">
              <LedgerLine label="Pool NAV" value={formatMoney(pool.netAssetValueUsd)} />
              <LedgerLine label="Weighted maturity" value={`${pool.weightedMaturityDays} days`} />
              <LedgerLine label="Expected loss" value={formatPercent(pool.expectedLossBps)} />
              <LedgerLine label="Wallet" value={walletLabel} />
              <LedgerLine
                label="Devnet slot"
                value={slotState === "loading" ? "Loading..." : slot?.toLocaleString() ?? "Unavailable"}
                tone={slotState === "error" ? "warning" : undefined}
              />
            </div>
            <div className="mt-4 rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-inset)] p-3">
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--vc-navy)]">
                <LockKeyhole size={16} />
                Confidential balance posture
              </div>
              <p className="text-sm leading-6 text-[var(--vc-muted)]">
                Individual positions are modeled as redacted while pool-level NAV, delinquency, maturity, and document hashes remain inspectable.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1500px] px-4 py-10 md:px-8" id="overview">
        <div className="grid gap-4 md:grid-cols-4">
          <MetricCard label="Principal" value={formatMoney(pool.totalPrincipalUsd)} detail={vaultConfig.pool.issuer} icon={<CircleDollarSign size={18} />} />
          <MetricCard label="Reserve" value={formatMoney(pool.reserveUsd)} detail={`${formatPercent(vaultConfig.pool.reserveRatioBps)} reserve ratio`} icon={<Landmark size={18} />} />
          <MetricCard label="Delinquency" value={formatPercent(pool.delinquencyBps)} detail="Pool-level public report" icon={<AlertTriangle size={18} />} tone="warning" />
          <MetricCard label="Transfer cap" value={formatPercent(vaultConfig.pool.maxInvestorConcentrationBps)} detail="Per-investor concentration" icon={<SlidersHorizontal size={18} />} />
        </div>
      </section>

      <section className="mx-auto max-w-[1500px] px-4 pb-10 md:px-8" id="workspace">
        <div className="mb-4 flex flex-col justify-between gap-3 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Product workspace</p>
            <h2 className="mt-2 text-3xl font-semibold text-[var(--vc-navy)]">Operate the vault from one controlled surface.</h2>
          </div>
          <p className="max-w-2xl text-sm leading-6 text-[var(--vc-muted)]">{roleMeta[activeRole].summary}</p>
        </div>

        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <Card className="h-fit overflow-hidden">
            <CardHeader>
              <div className="text-sm font-semibold text-[var(--vc-navy)]">Workflow roles</div>
            </CardHeader>
            <CardContent className="grid gap-2">
              {(Object.keys(roleMeta) as Role[]).map((role) => (
                <button
                  aria-selected={activeRole === role}
                  className={cn(
                    "flex items-center justify-between rounded-[4px] border p-3 text-left transition-colors",
                    activeRole === role
                      ? "border-[var(--vc-green)] bg-[#34d399]/12 text-[var(--vc-navy)]"
                      : "border-[var(--vc-border)] bg-[var(--vc-bg)] text-[var(--vc-muted)] hover:bg-[var(--vc-surface)]",
                  )}
                  key={role}
                  onClick={() => selectRole(role)}
                  role="tab"
                  type="button"
                >
                  <span className="flex items-center gap-2 font-semibold">{roleMeta[role].icon}{roleMeta[role].label}</span>
                  <ChevronRight size={16} />
                </button>
              ))}
            </CardContent>
          </Card>

          <div ref={rolePanelRef}>
            {activeRole === "investor" && (
              <InvestorDesk
                canSignIntent={canSignIntent}
                policyRef={policyRef}
                selectedCredential={selectedCredential}
                selectedTranche={selectedTranche}
                selectedTrancheConfig={selectedTrancheConfig}
                selectedWallet={selectedWallet}
                setPolicyPulse={setPolicyPulse}
                setSelectedTranche={setSelectedTranche}
                setSelectedWallet={setSelectedWallet}
                setTransferAmount={setTransferAmount}
                signSubscriptionIntent={signSubscriptionIntent}
                signingMessage={signingMessage}
                signingState={signingState}
                transactionReadiness={transactionReadiness}
                transferAmount={transferAmount}
                transferDecision={transferDecision}
                walletConnected={wallet.connected}
              />
            )}
            {activeRole === "issuer" && (
              <IssuerDesk
                approvedAssets={approvedAssets}
                issuerApprovals={issuerApprovals}
                pendingAssets={pendingAssets}
                setIssuerApprovals={setIssuerApprovals}
                transactionReadiness={transactionReadiness}
              />
            )}
            {activeRole === "auditor" && (
              <AuditorDesk
                auditorPublished={auditorPublished}
                pool={pool}
                setAuditorPublished={setAuditorPublished}
              />
            )}
            {activeRole === "operator" && (
              <OperatorDesk readiness={readiness} transactionReadiness={transactionReadiness} mintPlan={mintPlan} />
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1500px] px-4 pb-10 md:px-8" id="waterfall">
        <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Waterfall lifecycle</p>
                <h2 className="mt-1 text-2xl font-semibold text-[var(--vc-navy)]">Repayment allocation path</h2>
              </div>
              <Badge tone={waterfall.unpaidUsd > 0 ? "danger" : "success"}>{waterfall.unpaidUsd > 0 ? "Shortfall" : "Waterfall satisfied"}</Badge>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3" ref={waterfallRef}>
                {waterfall.distributions.map((distribution, index) => (
                  <div className="grid gap-2 rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-bg)] p-3" data-waterfall-step key={distribution.recipient}>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold">{index + 1}. {distribution.recipient}</span>
                      <strong>{formatMoney(distribution.amountUsd)}</strong>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--vc-inset)]">
                      <div
                        className="h-2 rounded-full bg-[var(--vc-green)]"
                        style={{ width: `${Math.max(4, (distribution.amountUsd / vaultConfig.repaymentScenario.incomingPaymentUsd) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
          <Card className="overflow-hidden">
            <CardHeader>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Vault lifecycle</p>
              <h2 className="mt-1 text-2xl font-semibold text-[var(--vc-navy)]">From invoice to controlled transfer</h2>
            </CardHeader>
            <CardContent className="grid gap-3">
              {[
                ["Document hash", "Issuer uploads receivable package and records immutable hash.", "ready"],
                ["Underwrite", "Advance rate, expected loss, maturity, and jurisdiction reviewed.", pendingAssets === 0 ? "ready" : "pending"],
                ["Mint tranches", "Token-2022 senior and junior mints are recorded on devnet.", "ready"],
                ["Transfer policy", "Credential, jurisdiction, purchaser, and concentration checks are modeled.", "prototype"],
                ["Repay escrow", "Waterfall program and escrow remain pending deployment.", "blocked"],
              ].map(([title, detail, state]) => (
                <div className="flex gap-3 rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-surface)] p-3" key={title}>
                  <StatusDot state={state} />
                  <div>
                    <div className="font-semibold">{title}</div>
                    <p className="text-sm leading-6 text-[var(--vc-muted)]">{detail}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="mx-auto max-w-[1500px] px-4 pb-10 md:px-8" id="runbook">
        <div className="grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
          <Card className="overflow-hidden">
            <CardHeader>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Docs and runbook</p>
              <h2 className="mt-1 text-2xl font-semibold text-[var(--vc-navy)]">Launch sequence</h2>
            </CardHeader>
            <CardContent className="grid gap-3">
              {[
                "Install dependencies and run local build, unit, contract, and smoke checks.",
                "Confirm devnet Token-2022 availability and payer balance without committing key material.",
                "Deploy Anchor vault once SBPF executable compatibility is resolved.",
                "Record program, escrow, transfer-hook, auditor authority, mint addresses, and signatures in STATUS.md.",
              ].map((step, index) => (
                <div className="flex gap-3 rounded-[4px] bg-[var(--vc-bg)] p-3" key={step}>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] bg-gradient-to-br from-[#34d399] to-[#0f9d6b] text-sm font-bold text-white">{index + 1}</span>
                  <p className="text-sm leading-6 text-[var(--vc-muted)]">{step}</p>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Deployment details</p>
                <h2 className="mt-1 text-2xl font-semibold text-[var(--vc-navy)]">Checked-in non-secret config</h2>
              </div>
              <Badge tone="info">{vaultConfig.network.cluster}</Badge>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <ConfigLine label="RPC" value={vaultConfig.network.rpcUrl} />
              <ConfigLine label="Vault program" value={vaultConfig.addresses.rwaVaultProgram} />
              <ConfigLine label="Senior mint" value={vaultConfig.addresses.seniorTrancheMint ?? "Pending"} />
              <ConfigLine label="Junior mint" value={vaultConfig.addresses.juniorTrancheMint ?? "Pending"} />
              <ConfigLine label="Transfer hook" value={vaultConfig.addresses.transferHookProgram ?? "Pending"} />
              <ConfigLine label="Repayment escrow" value={vaultConfig.addresses.repaymentEscrow ?? "Pending"} />
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="mx-auto max-w-[1500px] px-4 pb-14 md:px-8" id="status">
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Launch status</p>
              <h2 className="mt-1 text-2xl font-semibold text-[var(--vc-navy)]">Not mainnet or testnet live until program execution is verified.</h2>
            </div>
            <Badge tone="warning">Launch gaps explicit</Badge>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {readiness.map((item) => (
              <div className="rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-bg)] p-4" key={item.label}>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <strong>{item.label}</strong>
                  <Badge tone={item.state === "ready" ? "success" : item.state === "blocked" ? "danger" : "info"}>{item.state}</Badge>
                </div>
                <p className="text-sm leading-6 text-[var(--vc-muted)]">{item.detail}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>
    </main>
  );
}

function InvestorDesk(props: {
  canSignIntent: boolean;
  policyRef: RefObject<HTMLDivElement | null>;
  selectedCredential: (typeof mockCredentials)[number];
  selectedTranche: string;
  selectedTrancheConfig: (typeof vaultConfig.tranches)[number] | undefined;
  selectedWallet: string;
  setPolicyPulse: (value: (previous: number) => number) => void;
  setSelectedTranche: (value: string) => void;
  setSelectedWallet: (value: string) => void;
  setTransferAmount: (value: number) => void;
  signSubscriptionIntent: () => void;
  signingMessage: string;
  signingState: SigningState;
  transactionReadiness: ReturnType<typeof getTransactionReadiness>;
  transferAmount: number;
  transferDecision: ReturnType<typeof evaluateTransferPolicy>;
  walletConnected: boolean;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
      <Card className="overflow-hidden" ref={props.policyRef}>
        <CardHeader className="flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Transfer policy</p>
            <h3 className="mt-1 text-2xl font-semibold">Eligibility decision</h3>
          </div>
          <Badge tone={props.transferDecision.allowed ? "success" : "danger"}>{props.transferDecision.allowed ? "Approved" : "Blocked"}</Badge>
        </CardHeader>
        <CardContent>
          <label className="mb-3 block text-xs font-bold uppercase tracking-[0.1em] text-[var(--vc-muted)]">
            Wallet credential
            <select
              className="mt-2 h-11 w-full rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-surface)] px-3 text-sm font-medium normal-case text-[var(--vc-text)]"
              value={props.selectedWallet}
              onChange={(event) => {
                props.setSelectedWallet(event.target.value);
                props.setPolicyPulse((value) => value + 1);
              }}
            >
              {mockCredentials.map((credential) => (
                <option key={credential.wallet} value={credential.wallet}>
                  {credential.legalName} - {credential.status}
                </option>
              ))}
            </select>
          </label>
          <label className="mb-3 block text-xs font-bold uppercase tracking-[0.1em] text-[var(--vc-muted)]">
            Subscription amount
            <input
              className="mt-2 h-11 w-full rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-surface)] px-3 text-sm font-medium normal-case text-[var(--vc-text)]"
              min="0"
              step="50000"
              type="number"
              value={props.transferAmount}
              onChange={(event) => {
                props.setTransferAmount(Number(event.target.value));
                props.setPolicyPulse((value) => value + 1);
              }}
            />
          </label>
          <div className={cn("rounded-[4px] border p-3", props.transferDecision.allowed ? "border-[#34d399]/35 bg-[#34d399]/12" : "border-[#fb7185]/35 bg-[#fb7185]/12")}>
            <strong>{props.transferDecision.allowed ? "Policy passed" : "Policy blocked"}</strong>
            <p className="mt-1 text-sm leading-6 text-[var(--vc-muted)]">{props.transferDecision.reason}</p>
          </div>
          <div className="mt-4 grid gap-2 text-sm text-[var(--vc-muted)]">
            <ConfigLine label="Jurisdiction" value={props.selectedCredential.jurisdiction} />
            <ConfigLine label="KYC status" value={props.selectedCredential.status} />
            <ConfigLine label="Qualified purchaser" value={props.selectedCredential.qualifiedPurchaser ? "Yes" : "No"} />
            <ConfigLine label="Current exposure" value={formatMoney(props.selectedCredential.currentExposureUsd)} />
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Investor dashboard</p>
          <h3 className="mt-1 text-2xl font-semibold">Subscription staging</h3>
        </CardHeader>
        <CardContent>
          <div className="mb-4 grid gap-3 md:grid-cols-2">
            {trancheSnapshots(vaultConfig).map((tranche) => (
              <button
                className={cn(
                  "rounded-[4px] border p-4 text-left transition-colors",
                  props.selectedTranche === tranche.id ? "border-[var(--vc-green)] bg-[#34d399]/12" : "border-[var(--vc-border)] bg-[var(--vc-bg)] hover:bg-[var(--vc-surface)]",
                )}
                key={tranche.id}
                onClick={() => props.setSelectedTranche(tranche.id)}
                type="button"
              >
                <div className="flex items-center justify-between gap-3">
                  <strong>{tranche.name}</strong>
                  <Badge tone={tranche.seniority === "senior" ? "info" : "warning"}>{tranche.symbol}</Badge>
                </div>
                <div className="mt-3 grid gap-1 text-sm text-[var(--vc-muted)]">
                  <span>{formatMoney(tranche.targetSizeUsd)} target</span>
                  <span>{formatPercent(tranche.couponBps)} coupon - {tranche.lockupDays}d lockup</span>
                </div>
              </button>
            ))}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <TicketMetric label="Requested" value={formatMoney(props.transferAmount)} />
            <TicketMetric label="Tranche" value={props.selectedTrancheConfig?.symbol ?? "N/A"} />
            <TicketMetric label="Wallet" value={props.walletConnected ? "Connected" : "Disconnected"} />
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <ExecutionState icon={<KeyRound size={17} />} title="Intent signature" state={props.walletConnected && props.transferDecision.allowed ? "ready" : "blocked"} detail="Available after wallet connection and policy approval." />
            <ExecutionState icon={<Send size={17} />} title="Devnet transaction" state={props.transactionReadiness.canSubmitDevnetTransaction ? "ready" : "blocked"} detail={`${props.transactionReadiness.missingComponents.length} launch components pending.`} />
          </div>
          <div className="mt-4 rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-bg)] p-3 text-sm leading-6 text-[var(--vc-muted)]">
            {!props.walletConnected
              ? "Wallet connection required before staging a subscription intent."
              : props.transferDecision.allowed
                ? props.transactionReadiness.blockerText
                : props.transferDecision.reason}
          </div>
          <Button className="mt-4 w-full" disabled={!props.canSignIntent} onClick={props.signSubscriptionIntent}>
            <Send size={17} />
            {props.signingState === "pending" ? "Waiting for signature" : "Sign subscription intent"}
          </Button>
          <div className={cn("mt-3 rounded-[4px] border p-3", signingToneClass(props.signingState))}>
            <strong>{signingTitle(props.signingState)}</strong>
            <p className="mt-1 text-sm leading-6 text-[var(--vc-muted)]">{props.signingMessage}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function IssuerDesk({
  approvedAssets,
  issuerApprovals,
  pendingAssets,
  setIssuerApprovals,
  transactionReadiness,
}: {
  approvedAssets: number;
  issuerApprovals: Record<string, "queued" | "approved">;
  pendingAssets: number;
  setIssuerApprovals: Dispatch<SetStateAction<Record<string, "queued" | "approved">>>;
  transactionReadiness: ReturnType<typeof getTransactionReadiness>;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
      <Card className="overflow-hidden">
        <CardHeader>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Issuer dashboard</p>
          <h3 className="mt-1 text-2xl font-semibold">Receivable approval queue</h3>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-[0.08em] text-[var(--vc-muted)]">
                <th className="border-b border-[var(--vc-border)] py-3 pr-3">Asset</th>
                <th className="border-b border-[var(--vc-border)] py-3 pr-3">Debtor</th>
                <th className="border-b border-[var(--vc-border)] py-3 pr-3">Principal</th>
                <th className="border-b border-[var(--vc-border)] py-3 pr-3">Maturity</th>
                <th className="border-b border-[var(--vc-border)] py-3 pr-3">Hash</th>
                <th className="border-b border-[var(--vc-border)] py-3 pr-3">Review</th>
              </tr>
            </thead>
            <tbody>
              {vaultConfig.assets.map((asset) => (
                <tr key={asset.id}>
                  <td className="border-b border-[var(--vc-border)] py-3 pr-3 font-semibold">{asset.id}</td>
                  <td className="border-b border-[var(--vc-border)] py-3 pr-3">{asset.debtorClass}<div className="text-xs text-[var(--vc-muted)]">{asset.jurisdiction}</div></td>
                  <td className="border-b border-[var(--vc-border)] py-3 pr-3">{formatMoney(asset.principalUsd)}</td>
                  <td className="border-b border-[var(--vc-border)] py-3 pr-3">{asset.maturityDays}d</td>
                  <td className="border-b border-[var(--vc-border)] py-3 pr-3 font-mono text-xs">{asset.documentHash.slice(0, 20)}...</td>
                  <td className="border-b border-[var(--vc-border)] py-3 pr-3">
                    <Button
                      disabled={issuerApprovals[asset.id] === "approved"}
                      onClick={() => setIssuerApprovals((current) => ({ ...current, [asset.id]: "approved" }))}
                      size="sm"
                      variant={issuerApprovals[asset.id] === "approved" ? "secondary" : "primary"}
                    >
                      {issuerApprovals[asset.id] === "approved" ? "Approved" : "Approve"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <Card className="overflow-hidden">
        <CardHeader>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Packaging state</p>
          <h3 className="mt-1 text-2xl font-semibold">Controls</h3>
        </CardHeader>
        <CardContent className="grid gap-3">
          <TicketMetric label="Approved assets" value={`${approvedAssets}/${vaultConfig.assets.length}`} />
          <TicketMetric label="Default account state" value="Frozen" />
          <TicketMetric label="Transfer fee" value={formatPercent(vaultConfig.pool.transferFeeBps)} />
          <div className={cn("rounded-[4px] border p-3", pendingAssets === 0 ? "border-[#34d399]/35 bg-[#34d399]/12" : "border-[#f0b429]/35 bg-[#f0b429]/12")}>
            <strong>{pendingAssets === 0 ? "Ready to package" : `${pendingAssets} reviews pending`}</strong>
            <p className="mt-1 text-sm leading-6 text-[var(--vc-muted)]">{transactionReadiness.blockerText}</p>
          </div>
          <Button variant="secondary"><PauseCircle size={17} /> Pause controls pending program deploy</Button>
        </CardContent>
      </Card>
    </div>
  );
}

function AuditorDesk({
  auditorPublished,
  pool,
  setAuditorPublished,
}: {
  auditorPublished: boolean;
  pool: ReturnType<typeof getPoolSummary>;
  setAuditorPublished: (value: boolean) => void;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
      <Card className="overflow-hidden">
        <CardHeader>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Auditor view</p>
          <h3 className="mt-1 text-2xl font-semibold">Disclosure package</h3>
        </CardHeader>
        <CardContent className="grid gap-3">
          <TicketMetric label="Scope" value="Pool level" />
          <TicketMetric label="Balances" value="Redacted" />
          <TicketMetric label="Disclosure key" value={vaultConfig.addresses.auditorViewAuthority ?? "Pending"} />
          <div className="rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-bg)] p-3">
            <strong>Latest pool report</strong>
            <p className="mt-1 text-sm leading-6 text-[var(--vc-muted)]">
              NAV {formatMoney(pool.netAssetValueUsd)}, expected loss {formatPercent(pool.expectedLossBps)}, delinquency {formatPercent(pool.delinquencyBps)}.
            </p>
          </div>
          <Button onClick={() => setAuditorPublished(true)}>
            <BadgeCheck size={17} />
            Publish auditor attestation
          </Button>
          {auditorPublished && (
            <div className="rounded-[4px] border border-[#34d399]/35 bg-[#34d399]/12 p-3">
              <strong>Attestation staged</strong>
              <p className="mt-1 text-sm leading-6 text-[var(--vc-muted)]">Local report state updated. Devnet transaction remains pending deployment.</p>
            </div>
          )}
        </CardContent>
      </Card>
      <Card className="overflow-hidden">
        <CardHeader>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Data room</p>
          <h3 className="mt-1 text-2xl font-semibold">Document hashes</h3>
        </CardHeader>
        <CardContent className="grid gap-3">
          {vaultConfig.assets.map((asset) => (
            <div className="rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-bg)] p-3" key={asset.id}>
              <div className="mb-2 flex items-center justify-between gap-3">
                <strong>{asset.id}</strong>
                <Badge tone={asset.status === "current" ? "success" : "warning"}>{asset.status}</Badge>
              </div>
              <code className="block break-all rounded-[4px] bg-[var(--vc-surface)] p-2 text-xs text-[var(--vc-muted)]">{asset.documentHash}</code>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function OperatorDesk({
  readiness,
  transactionReadiness,
  mintPlan,
}: {
  readiness: ReturnType<typeof getLaunchReadiness>;
  transactionReadiness: ReturnType<typeof getTransactionReadiness>;
  mintPlan: ReturnType<typeof token2022MintPlan>;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
      <Card className="overflow-hidden">
        <CardHeader>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Deployment readiness</p>
          <h3 className="mt-1 text-2xl font-semibold">Launch gates</h3>
        </CardHeader>
        <CardContent className="grid gap-3">
          {readiness.map((item) => (
            <div className="rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-bg)] p-3" key={item.label}>
              <div className="mb-1 flex items-center justify-between gap-3">
                <strong>{item.label}</strong>
                <Badge tone={item.state === "ready" ? "success" : item.state === "blocked" ? "danger" : "info"}>{item.state}</Badge>
              </div>
              <p className="text-sm leading-6 text-[var(--vc-muted)]">{item.detail}</p>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card className="overflow-hidden">
        <CardHeader>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--vc-gold)]">Token-2022 plan</p>
          <h3 className="mt-1 text-2xl font-semibold">Mint extensions</h3>
        </CardHeader>
        <CardContent className="grid gap-3">
          {mintPlan.map((plan) => (
            <div className="rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-bg)] p-3" key={plan.trancheId}>
              <div className="mb-2 flex items-center justify-between">
                <strong>{plan.symbol}</strong>
                <Badge tone="info">{plan.trancheId}</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(plan.extensions).map(([key, value]) => (
                  <Badge key={key} tone={value ? "success" : "neutral"}>{key}</Badge>
                ))}
              </div>
            </div>
          ))}
          <div className="rounded-[4px] border border-[#f0b429]/35 bg-[#f0b429]/12 p-3">
            <strong>Transaction gate</strong>
            <p className="mt-1 text-sm leading-6 text-[var(--vc-muted)]">{transactionReadiness.blockerText}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function MetricCard({ label, value, detail, icon, tone }: { label: string; value: string; detail: string; icon: ReactNode; tone?: "warning" }) {
  return (
    <Card className="overflow-hidden">
      <CardContent>
        <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-[4px] bg-[var(--vc-inset)] text-[var(--vc-navy)]">{icon}</div>
        <p className="text-xs font-bold uppercase tracking-[0.1em] text-[var(--vc-muted)]">{label}</p>
        <strong className={cn("mt-2 block text-2xl", tone === "warning" ? "text-[var(--vc-warning)]" : "text-[var(--vc-text)]")}>{value}</strong>
        <p className="mt-1 text-sm leading-6 text-[var(--vc-muted)]">{detail}</p>
      </CardContent>
    </Card>
  );
}

function LedgerLine({ label, value, tone }: { label: string; value: string; tone?: "warning" }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-surface)] px-3 py-2" data-ledger-row>
      <span className="text-sm text-[var(--vc-muted)]">{label}</span>
      <strong className={cn("truncate text-right", tone === "warning" && "text-[var(--vc-warning)]")}>{value}</strong>
    </div>
  );
}

function TicketMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-bg)] p-3">
      <p className="text-xs font-bold uppercase tracking-[0.1em] text-[var(--vc-muted)]">{label}</p>
      <strong className="mt-1 block break-words">{value}</strong>
    </div>
  );
}

function ExecutionState({ icon, title, state, detail }: { icon: ReactNode; title: string; state: "ready" | "blocked"; detail: string }) {
  return (
    <div className={cn("rounded-[4px] border p-3", state === "ready" ? "border-[#34d399]/35 bg-[#34d399]/12" : "border-[#fb7185]/35 bg-[#fb7185]/12")}>
      <div className="mb-1 flex items-center gap-2 font-semibold">{icon}{title}</div>
      <p className="text-sm leading-6 text-[var(--vc-muted)]">{detail}</p>
    </div>
  );
}

function StatusDot({ state }: { state: string }) {
  const className =
    state === "ready"
      ? "bg-[var(--vc-success)]"
      : state === "blocked"
        ? "bg-[var(--vc-danger)]"
        : "bg-[var(--vc-info)]";
  return <span className={cn("mt-1 h-3 w-3 shrink-0 rounded-full", className)} />;
}

function ConfigLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 rounded-[4px] border border-[var(--vc-border)] bg-[var(--vc-bg)] p-3 md:grid-cols-[150px_1fr]">
      <span className="text-xs font-bold uppercase tracking-[0.1em] text-[var(--vc-muted)]">{label}</span>
      <span className="break-all font-mono text-xs text-[var(--vc-text)]">{value}</span>
    </div>
  );
}

function signingTitle(state: SigningState) {
  if (state === "pending") return "Signature pending";
  if (state === "success") return "Intent staged";
  if (state === "error") return "Signature failed";
  return "Idle";
}

function signingToneClass(state: SigningState) {
  if (state === "success") return "border-[#34d399]/35 bg-[#34d399]/12";
  if (state === "error") return "border-[#fb7185]/35 bg-[#fb7185]/12";
  if (state === "pending") return "border-[#60a5fa]/35 bg-[#60a5fa]/12";
  return "border-[var(--vc-border)] bg-[var(--vc-bg)]";
}
