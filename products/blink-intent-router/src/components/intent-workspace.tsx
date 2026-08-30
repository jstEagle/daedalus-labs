"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { Transaction } from "@solana/web3.js";
import gsap from "gsap";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  Copy,
  ExternalLink,
  FileSignature,
  Gauge,
  Link2,
  Loader2,
  Lock,
  Network,
  RefreshCcw,
  Rocket,
  TerminalSquare,
  Wallet,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { routerConfig } from "@/config/app.config";
import { buildQuote, defaultIntent, encodeIntentParams, getIntentReadiness, type IntentInput } from "@/lib/intent";
import type { ActionSimulation } from "@/lib/solana-action";
import { cn } from "@/lib/utils";

const tokenSymbols = routerConfig.supportedTokens.map((token) => token.symbol);
const initialRenderTime = new Date("2026-06-19T00:00:00.000Z");
type SignatureState = "idle" | "building" | "ready" | "blocked" | "signing" | "signed" | "error";
type ProductSection = "overview" | "console" | "actions" | "status" | "docs";

const sections: Array<{ id: ProductSection; label: string; icon: typeof Activity }> = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "console", label: "Console", icon: TerminalSquare },
  { id: "actions", label: "Blinks", icon: Link2 },
  { id: "status", label: "Status", icon: Gauge },
  { id: "docs", label: "Runbook", icon: BookOpen },
];

export function IntentWorkspace() {
  const wallet = useWallet();
  const shellRef = useRef<HTMLDivElement>(null);
  const visualRef = useRef<HTMLDivElement>(null);
  const [activeSection, setActiveSection] = useState<ProductSection>("overview");
  const [intent, setIntent] = useState<IntentInput>(defaultIntent());
  const [previewedTransaction, setPreviewedTransaction] = useState<Transaction | null>(null);
  const [preflightResult, setPreflightResult] = useState<ActionSimulation | null>(null);
  const [signatureState, setSignatureState] = useState<SignatureState>("idle");
  const [statusMessage, setStatusMessage] = useState("Connect a devnet wallet to build the Action transaction.");
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState(routerConfig.baseUrl);
  const [refreshedAt, setRefreshedAt] = useState(initialRenderTime);
  const [now, setNow] = useState(initialRenderTime);
  const readiness = useMemo(() => getIntentReadiness(intent), [intent]);
  const quote = useMemo(() => {
    if (!readiness.ok) return null;
    return buildQuote(intent, refreshedAt);
  }, [intent, readiness.ok, refreshedAt]);
  const blinkUrl = useMemo(() => `${origin}/api/actions/intent?${encodeIntentParams(intent).toString()}`, [intent, origin]);
  const quoteExpired = quote ? new Date(quote.expiresAt).getTime() <= now.getTime() : false;
  const secondsUntilExpiry = quote ? Math.max(0, Math.ceil((new Date(quote.expiresAt).getTime() - now.getTime()) / 1000)) : 0;
  const preflightTone = preflightResult?.status === "passed" ? "mint" : preflightResult ? "amber" : "slate";
  const canSign = Boolean(previewedTransaction && preflightResult?.status === "passed" && signatureState !== "signing");

  useEffect(() => {
    const refresh = window.setTimeout(() => {
      const mountedAt = new Date();
      setOrigin(window.location.origin);
      setRefreshedAt(mountedAt);
      setNow(mountedAt);
    }, 0);
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => {
      window.clearTimeout(refresh);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!shellRef.current || !visualRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-hero-step]", {
        opacity: 0,
        y: 18,
        duration: 0.62,
        ease: "power3.out",
        stagger: 0.08,
      });
      gsap.from("[data-route-node]", {
        opacity: 0,
        scale: 0.88,
        duration: 0.5,
        ease: "back.out(1.7)",
        stagger: 0.08,
        delay: 0.18,
      });
      gsap.to("[data-pulse-line]", {
        opacity: 0.35,
        duration: 1.4,
        yoyo: true,
        repeat: -1,
        ease: "sine.inOut",
      });
    }, shellRef);
    return () => ctx.revert();
  }, []);

  useEffect(() => {
    if (!shellRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo("[data-view-panel]", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.22, ease: "power2.out" });
    }, shellRef);
    return () => ctx.revert();
  }, [activeSection, signatureState]);

  function updateIntent<K extends keyof IntentInput>(key: K, value: IntentInput[K]) {
    setIntent((current) => ({ ...current, [key]: value }));
    setPreviewedTransaction(null);
    setPreflightResult(null);
    setSignatureState("idle");
    setStatusMessage("Intent changed. Build a fresh wallet preview before signing.");
  }

  async function copyBlink() {
    await navigator.clipboard.writeText(blinkUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  function refreshQuote() {
    setRefreshedAt(new Date());
    setPreviewedTransaction(null);
    setPreflightResult(null);
    setSignatureState("idle");
    setStatusMessage("Quote refreshed. Build a new wallet preview before signing.");
  }

  async function buildWalletPreview() {
    if (!wallet.publicKey) {
      setSignatureState("error");
      setStatusMessage("Connect Phantom or Solflare before building the wallet preview.");
      return;
    }
    if (!readiness.ok) {
      setSignatureState("error");
      setStatusMessage(readiness.errors.join(" "));
      return;
    }
    if (quoteExpired) {
      setSignatureState("error");
      setStatusMessage("Quote expired. Refresh before signing.");
      return;
    }

    setSignatureState("building");
    setStatusMessage("Requesting Action POST transaction and devnet preflight...");

    try {
      const response = await fetch(blinkUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account: wallet.publicKey.toBase58(), simulate: true }),
      });
      const payload = (await response.json()) as {
        transaction?: string;
        message?: string;
        simulation?: ActionSimulation;
        error?: { message?: string };
      };

      if (!response.ok || !payload.transaction) {
        throw new Error(payload.error?.message ?? "Action POST did not return a transaction.");
      }

      const transaction = Transaction.from(base64ToBytes(payload.transaction));
      setPreviewedTransaction(transaction);
      setPreflightResult(payload.simulation ?? null);
      setSignatureState(payload.simulation && payload.simulation.status !== "passed" ? "blocked" : "ready");
      setStatusMessage(
        payload.simulation?.blocker ??
          payload.simulation?.error ??
          payload.message ??
          "Transaction is ready for wallet signature preview.",
      );
    } catch (error) {
      setPreviewedTransaction(null);
      setPreflightResult(null);
      setSignatureState("error");
      setStatusMessage(error instanceof Error ? error.message : "Unable to build wallet preview.");
    }
  }

  async function signPreview() {
    if (!wallet.signTransaction) {
      setSignatureState("error");
      setStatusMessage("Connected wallet does not expose signTransaction.");
      return;
    }
    if (!previewedTransaction) {
      setSignatureState("error");
      setStatusMessage("Build the wallet preview before signing.");
      return;
    }
    if (preflightResult?.status !== "passed") {
      setSignatureState("blocked");
      setStatusMessage(preflightResult?.blocker ?? preflightResult?.error ?? "Preflight must pass before local signing is enabled.");
      return;
    }

    setSignatureState("signing");
    setStatusMessage("Waiting for wallet signature...");

    try {
      const signed = await wallet.signTransaction(previewedTransaction);
      setPreviewedTransaction(signed);
      setSignatureState("signed");
      setStatusMessage("Signed locally. Submission remains disabled until devnet deployment evidence is recorded.");
    } catch (error) {
      setSignatureState("error");
      setStatusMessage(error instanceof Error ? error.message : "Wallet signature was rejected.");
    }
  }

  return (
    <main ref={shellRef} className="min-h-screen text-[#edeef7]">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#08080f]/85 backdrop-blur">
        <div className="mx-auto flex w-[min(1180px,calc(100vw-24px))] flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-4">
            <a className="flex items-center gap-3" href="#overview" onClick={() => setActiveSection("overview")}>
              <BrandMark />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#7c8099]">Solana devnet launch console</p>
                <h1 className="font-[var(--font-space)] text-xl font-semibold leading-tight tracking-tight bg-gradient-to-r from-white via-[#cfc6ff] to-[#9a8bff] bg-clip-text text-transparent">Blink Intent Router</h1>
              </div>
            </a>
            <div className="lg:hidden">
              <WalletMultiButton />
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto rounded-[6px] border border-white/10 bg-white/[0.04] p-1" aria-label="Product sections">
            {sections.map((section) => {
              const Icon = section.icon;
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => setActiveSection(section.id)}
                  className={cn(
                    "inline-flex min-h-9 shrink-0 items-center gap-2 rounded-[8px] px-3 text-sm font-semibold text-[#9a9eb4] transition hover:text-white",
                    activeSection === section.id &&
                      "bg-[#7c6cff]/15 text-white shadow-[0_0_0_1px_rgba(124,108,255,0.35),0_8px_24px_-14px_rgba(124,108,255,0.9)]",
                  )}
                >
                  <Icon size={15} />
                  {section.label}
                </button>
              );
            })}
          </nav>
          <div className="hidden lg:block">
            <WalletMultiButton />
          </div>
        </div>
      </header>

      <div className="mx-auto w-[min(1180px,calc(100vw-24px))] py-6 lg:py-8">
        {activeSection === "overview" ? (
          <OverviewSection
            quote={quote}
            quoteExpired={quoteExpired}
            secondsUntilExpiry={secondsUntilExpiry}
            visualRef={visualRef}
            onOpenConsole={() => setActiveSection("console")}
            onOpenActions={() => setActiveSection("actions")}
          />
        ) : null}

        {activeSection === "console" ? (
          <ConsoleSection
            intent={intent}
            updateIntent={updateIntent}
            readiness={readiness}
            quote={quote}
            quoteExpired={quoteExpired}
            secondsUntilExpiry={secondsUntilExpiry}
            refreshQuote={refreshQuote}
            blinkUrl={blinkUrl}
          />
        ) : null}

        {activeSection === "actions" ? (
          <ActionsSection
            walletConnected={Boolean(wallet.publicKey)}
            walletAddress={wallet.publicKey?.toBase58() ?? null}
            blinkUrl={blinkUrl}
            copied={copied}
            copyBlink={copyBlink}
            signatureState={signatureState}
            statusMessage={statusMessage}
            preflightResult={preflightResult}
            preflightTone={preflightTone}
            previewedTransaction={previewedTransaction}
            buildWalletPreview={buildWalletPreview}
            signPreview={signPreview}
            canSign={canSign}
            readinessOk={readiness.ok}
            quoteExpired={quoteExpired}
          />
        ) : null}

        {activeSection === "status" ? <StatusSection preflightResult={preflightResult} /> : null}
        {activeSection === "docs" ? <DocsSection /> : null}
      </div>
    </main>
  );
}

function OverviewSection({
  quote,
  quoteExpired,
  secondsUntilExpiry,
  visualRef,
  onOpenConsole,
  onOpenActions,
}: {
  quote: ReturnType<typeof buildQuote> | null;
  quoteExpired: boolean;
  secondsUntilExpiry: number;
  visualRef: React.RefObject<HTMLDivElement | null>;
  onOpenConsole: () => void;
  onOpenActions: () => void;
}) {
  return (
    <section id="overview" data-view-panel className="grid gap-6 lg:grid-cols-[1.02fr_0.98fr] lg:items-stretch">
      <div className="flex min-h-[620px] flex-col justify-between rounded-[8px] border border-white/10 bg-[#0e0e1a] p-6 lg:p-8">
        <div>
          <Badge tone="blue" data-hero-step>
            Actions/Blinks RFQ router
          </Badge>
          <h2 data-hero-step className="mt-5 max-w-3xl font-[var(--font-space)] text-4xl font-semibold leading-[1.05] tracking-normal text-[#edeef7] md:text-6xl">
            Turn every Solana intent into a wallet-verifiable execution link.
          </h2>
          <p data-hero-step className="mt-5 max-w-2xl text-base leading-7 text-[#9a9eb4] md:text-lg">
            Create swap, limit, vault, and repayment intents that compile into Solana Action transactions with route commitments,
            quote expiry, fee policy, and previewable failure states.
          </p>
          <div data-hero-step className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button size="lg" onClick={onOpenConsole}>
              Open console <ArrowRight size={17} />
            </Button>
            <Button size="lg" variant="secondary" onClick={onOpenActions}>
              Inspect Blink flow <FileSignature size={17} />
            </Button>
          </div>
        </div>
        <div data-hero-step className="mt-8 grid gap-2 sm:grid-cols-3">
          <HeroMetric label="Best fill" value={quote ? `${quote.expectedOutput} SOL`.replace("SOL", "USDC") : "Unavailable"} />
          <HeroMetric label="Quote state" value={quote ? (quoteExpired ? "Expired" : `${secondsUntilExpiry}s live`) : "Invalid"} />
          <HeroMetric label="Program" value={routerConfig.settlementProgramId.slice(0, 8)} />
        </div>
      </div>

      <div ref={visualRef} className="hero-grid relative min-h-[620px] overflow-hidden rounded-[8px] border border-white/10 bg-slate-950 p-5 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_65%_22%,rgba(34,211,238,0.22),transparent_28%),radial-gradient(circle_at_25%_70%,rgba(124,108,255,0.3),transparent_34%)]" />
        <div className="relative z-10 grid h-full grid-rows-[auto_1fr_auto] gap-5">
          <div data-hero-step className="flex items-center justify-between rounded-[6px] border border-white/15 bg-white/[0.05] p-4 backdrop-blur">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-300">Live intent packet</p>
              <strong className="mt-1 block font-[var(--font-space)] text-2xl font-semibold">SOL {">"} USDC</strong>
            </div>
            <Badge tone="mint">Mock solver online</Badge>
          </div>

          <div className="relative grid place-items-center">
            <div data-pulse-line className="absolute left-[18%] right-[18%] top-1/2 h-px bg-[#22d3ee]" />
            <RouteNode title="Creator" detail="research-desk" className="absolute left-2 top-[22%]" />
            <RouteNode title="Action API" detail="GET + POST" className="absolute left-[35%] top-[10%]" />
            <RouteNode title="Solver RFQ" detail="best fill" className="absolute right-4 top-[30%]" />
            <RouteNode title="Wallet" detail="preview + sign" className="absolute bottom-[18%] left-[28%]" />
            <RouteNode title="Commitment" detail="PDA route hash" className="absolute bottom-[8%] right-[16%]" />
            <div data-route-node className="rounded-full border border-[#22d3ee]/60 bg-[#22d3ee]/15 p-8 shadow-[0_0_80px_rgba(34,211,238,0.18)]">
              <Network size={64} />
            </div>
          </div>

          <div data-hero-step className="rounded-[6px] border border-white/15 bg-black/35 p-4 font-mono text-xs text-slate-200">
            <div className="mb-2 flex items-center gap-2 text-[#22d3ee]">
              <CircleDot size={12} /> action response
            </div>
            <p>{`{ type: "transaction", instructions: 3, preflight: "${routerConfig.cluster}" }`}</p>
            <p className="mt-2 text-[#5f6379]">routeHash: {quote?.routeHash.slice(0, 32) ?? "pending"}...</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function ConsoleSection({
  intent,
  updateIntent,
  readiness,
  quote,
  quoteExpired,
  secondsUntilExpiry,
  refreshQuote,
  blinkUrl,
}: {
  intent: IntentInput;
  updateIntent: <K extends keyof IntentInput>(key: K, value: IntentInput[K]) => void;
  readiness: ReturnType<typeof getIntentReadiness>;
  quote: ReturnType<typeof buildQuote> | null;
  quoteExpired: boolean;
  secondsUntilExpiry: number;
  refreshQuote: () => void;
  blinkUrl: string;
}) {
  return (
    <section data-view-panel className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
      <Panel>
        <PanelHeader>
          <div>
            <p className="text-xs font-semibold uppercase text-[#7c8099]">Intent console</p>
            <h2 className="mt-1 font-[var(--font-space)] text-2xl font-semibold">Build a constrained route</h2>
          </div>
          <Badge tone={readiness.ok ? "mint" : "red"}>{readiness.ok ? "Ready" : "Invalid"}</Badge>
        </PanelHeader>
        <PanelBody>
          <div className="grid gap-4">
            <Field label="Intent type">
              <select className={inputClass} value={intent.intentType} onChange={(event) => updateIntent("intentType", event.target.value as IntentInput["intentType"])}>
                <option value="swap">Swap</option>
                <option value="limit-buy">Limit buy</option>
                <option value="vault-deposit">Vault deposit</option>
                <option value="repay-loan">Repay loan</option>
              </select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Input">
                <select className={inputClass} value={intent.inputToken} onChange={(event) => updateIntent("inputToken", event.target.value)}>
                  {tokenSymbols.map((symbol) => (
                    <option key={symbol} value={symbol}>{symbol}</option>
                  ))}
                </select>
              </Field>
              <Field label="Output">
                <select className={inputClass} value={intent.outputToken} onChange={(event) => updateIntent("outputToken", event.target.value)}>
                  {tokenSymbols.map((symbol) => (
                    <option key={symbol} value={symbol}>{symbol}</option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Amount">
                <input className={inputClass} type="number" min="0" step="0.01" value={intent.amount} onChange={(event) => updateIntent("amount", Number(event.target.value))} />
              </Field>
              <Field label="Slippage bps">
                <input className={inputClass} type="number" min="1" max="500" value={intent.slippageBps} onChange={(event) => updateIntent("slippageBps", Number(event.target.value))} />
              </Field>
            </div>
            {intent.intentType === "limit-buy" ? (
              <Field label="Limit price">
                <input className={inputClass} type="number" min="0" step="0.01" value={intent.limitPrice ?? ""} onChange={(event) => updateIntent("limitPrice", event.target.value === "" ? undefined : Number(event.target.value))} />
              </Field>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Expiry minutes">
                <input className={inputClass} type="number" min="1" max="240" value={intent.expiryMinutes} onChange={(event) => updateIntent("expiryMinutes", Number(event.target.value))} />
              </Field>
              <Field label="Creator">
                <input className={inputClass} value={intent.creator} onChange={(event) => updateIntent("creator", event.target.value)} />
              </Field>
            </div>
            <fieldset>
              <legend className="mb-2 text-xs font-bold uppercase text-[#7c8099]">Allowed venues</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {routerConfig.allowedVenues.map((venue) => (
                  <label key={venue} className="flex min-h-10 items-center gap-2 rounded-[5px] border border-white/10 bg-white/[0.04] px-3 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={intent.allowedVenues.includes(venue)}
                      onChange={(event) => {
                        const next = event.target.checked
                          ? [...intent.allowedVenues, venue]
                          : intent.allowedVenues.filter((current) => current !== venue);
                        updateIntent("allowedVenues", next.length > 0 ? next : ["mock-rfq"]);
                      }}
                    />
                    {venue}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </PanelBody>
      </Panel>

      <div className="grid gap-5">
        <div className="grid gap-3 sm:grid-cols-4">
          <MetricCard label="Best fill" value={quote ? `${quote.expectedOutput} ${intent.outputToken}` : "Unavailable"} />
          <MetricCard label="Min output" value={quote ? `${quote.minOutput} ${intent.outputToken}` : "Fix intent"} />
          <MetricCard label="Fee" value={`${routerConfig.feeBps} bps`} />
          <MetricCard label="Expires" value={quote ? (quoteExpired ? "Expired" : `${secondsUntilExpiry}s`) : "-"} tone={quoteExpired ? "amber" : "slate"} />
        </div>
        <Panel>
          <PanelHeader>
            <div>
              <p className="text-xs font-semibold uppercase text-[#7c8099]">Route preview</p>
              <h2 className="mt-1 font-[var(--font-space)] text-2xl font-semibold">Wallet-visible facts</h2>
            </div>
            <Button variant="secondary" onClick={refreshQuote}>
              <RefreshCcw size={16} /> Preview route
            </Button>
          </PanelHeader>
          <PanelBody>
            {readiness.ok && quote ? (
              <div className="grid gap-5 lg:grid-cols-[0.78fr_1.22fr]">
                <div className="rounded-[6px] border border-[#7c6cff]/25 bg-[#7c6cff]/10 p-4">
                  <p className="text-xs font-semibold uppercase text-[#7c8099]">Solver route</p>
                  <strong className="mt-2 block text-xl">{quote.solver}</strong>
                  <ol className="mt-4 grid gap-2">
                    {quote.route.map((hop) => (
                      <li key={hop} className="flex items-center gap-2 text-sm font-semibold text-[#bcbfd2]">
                        <ChevronRight size={14} className="text-[#a99bff]" /> {hop}
                      </li>
                    ))}
                  </ol>
                </div>
                <FactGrid
                  facts={[
                    ["Route hash", `${quote.routeHash.slice(0, 32)}...`],
                    ["Settlement program", `${routerConfig.settlementProgramId.slice(0, 16)}...`],
                    ["Priority fee", `${routerConfig.priorityFeeMicroLamports} micro-lamports/CU`],
                    ["Blink URL", blinkUrl],
                    ["Simulation", quote.simulation],
                    ["Quote state", quoteExpired ? "expired" : "fresh"],
                  ]}
                />
              </div>
            ) : (
              <EmptyState title="No route available" body={readiness.errors.join(" ") || "Fix the intent inputs to preview a route."} icon={AlertTriangle} />
            )}
            {readiness.warnings.length > 0 ? (
              <div className="mt-4 rounded-[6px] border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-200">
                {readiness.warnings.join(" ")}
              </div>
            ) : null}
          </PanelBody>
        </Panel>
      </div>
    </section>
  );
}

function ActionsSection(props: {
  walletConnected: boolean;
  walletAddress: string | null;
  blinkUrl: string;
  copied: boolean;
  copyBlink: () => void;
  signatureState: SignatureState;
  statusMessage: string;
  preflightResult: ActionSimulation | null;
  preflightTone: "blue" | "mint" | "amber" | "red" | "slate";
  previewedTransaction: Transaction | null;
  buildWalletPreview: () => void;
  signPreview: () => void;
  canSign: boolean;
  readinessOk: boolean;
  quoteExpired: boolean;
}) {
  const flowSteps = [
    ["GET metadata", "Action clients render title, icon, label, and linked transaction actions.", "ready"],
    ["POST transaction", "Wallet posts account and receives a base64 transaction.", props.previewedTransaction ? "ready" : "waiting"],
    ["Devnet preflight", props.preflightResult?.blocker ?? props.preflightResult?.status ?? "Run wallet preview", props.preflightResult?.status ?? "waiting"],
    ["Wallet signature", signatureLabel(props.signatureState), props.signatureState],
  ];

  return (
    <section data-view-panel className="grid gap-5 lg:grid-cols-[0.92fr_1.08fr]">
      <Panel>
        <PanelHeader>
          <div>
            <p className="text-xs font-semibold uppercase text-[#7c8099]">Blink builder</p>
            <h2 className="mt-1 font-[var(--font-space)] text-2xl font-semibold">Shareable Action endpoint</h2>
          </div>
          <Badge tone="blue">GET / POST / OPTIONS</Badge>
        </PanelHeader>
        <PanelBody>
          <div className="rounded-[6px] border border-white/10 bg-white/[0.04] p-3">
            <p className="break-all font-mono text-xs leading-5 text-[#9a9eb4]">{props.blinkUrl}</p>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Button variant="secondary" onClick={props.copyBlink}>
              <Copy size={16} /> {props.copied ? "Copied" : "Copy Blink URL"}
            </Button>
            <Button asChild variant="secondary">
              <a href={props.blinkUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={16} /> Open Action
              </a>
            </Button>
          </div>
          <div className="mt-5 grid gap-3">
            {flowSteps.map(([title, body, state]) => (
              <div key={title} className="grid grid-cols-[2rem_1fr] gap-3 rounded-[6px] border border-white/10 p-3">
                <StateIcon state={state} />
                <div>
                  <strong className="text-sm">{title}</strong>
                  <p className="mt-1 text-sm leading-5 text-[#9a9eb4]">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader>
          <div>
            <p className="text-xs font-semibold uppercase text-[#7c8099]">Wallet simulation</p>
            <h2 className="mt-1 font-[var(--font-space)] text-2xl font-semibold">Preflight-gated signature flow</h2>
          </div>
          <Badge tone={props.walletConnected ? "mint" : "amber"}>{props.walletConnected ? "Wallet connected" : "Wallet required"}</Badge>
        </PanelHeader>
        <PanelBody>
          <div className={cn("rounded-[6px] border p-4", props.signatureState === "blocked" ? "border-amber-400/30 bg-amber-400/10" : props.signatureState === "error" ? "border-red-400/30 bg-red-400/10" : "border-white/10 bg-[#0e0e1a]")}>
            <div className="flex items-start gap-3">
              {props.signatureState === "building" || props.signatureState === "signing" ? <Loader2 className="mt-1 animate-spin text-[#a99bff]" size={20} /> : <FileSignature className="mt-1 text-[#a99bff]" size={20} />}
              <div>
                <strong>{signatureLabel(props.signatureState)}</strong>
                <p className="mt-1 text-sm leading-6 text-[#9a9eb4]">{props.statusMessage}</p>
              </div>
            </div>
          </div>
          <FactGrid
            className="mt-5"
            facts={[
              ["Wallet", props.walletAddress ?? "Not connected"],
              ["RPC", routerConfig.rpcUrl],
              ["Preflight", props.preflightResult?.status ?? "not run"],
              ["Instructions", props.previewedTransaction ? String(props.previewedTransaction.instructions.length) : "-"],
              ["Signature mode", "Local preview only"],
              ["Submit state", "Disabled until devnet deployment"],
            ]}
          />
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Button variant="secondary" onClick={props.buildWalletPreview} disabled={!props.readinessOk || props.quoteExpired || props.signatureState === "building"}>
              {props.signatureState === "building" ? <Loader2 size={16} className="animate-spin" /> : <Wallet size={16} />}
              Build transaction
            </Button>
            <Button onClick={props.signPreview} disabled={!props.canSign}>
              <FileSignature size={16} /> Sign intent
            </Button>
            <Button variant="secondary" disabled title="Requires deployed devnet settlement program">
              <Lock size={16} /> Submit signed transaction
            </Button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge tone={props.preflightTone}>preflight: {props.preflightResult?.status ?? "not run"}</Badge>
            <Badge tone="slate">cluster: {routerConfig.cluster}</Badge>
            <Badge tone="slate">compute: {routerConfig.computeUnitLimit}</Badge>
          </div>
        </PanelBody>
      </Panel>
    </section>
  );
}

function StatusSection({ preflightResult }: { preflightResult: ActionSimulation | null }) {
  return (
    <section data-view-panel className="grid gap-5 lg:grid-cols-[0.78fr_1.22fr]">
      <Panel>
        <PanelHeader>
          <div>
            <p className="text-xs font-semibold uppercase text-[#7c8099]">Launch status</p>
            <h2 className="mt-1 font-[var(--font-space)] text-2xl font-semibold">Devnet readiness</h2>
          </div>
          <Badge tone="amber">Not deployed</Badge>
        </PanelHeader>
        <PanelBody>
          <div className="grid gap-3">
            <StatusRow label="Web app" status="pass" body="Local Next.js app, Action routes, and wallet preview flow are implemented." />
            <StatusRow label="Action transaction shape" status="pass" body="POST returns a base64 Solana transaction with three instructions and 32-byte route commitment." />
            <StatusRow label="Preflight gate" status="pass" body="Signing stays disabled unless devnet simulation passes." />
            <StatusRow label="Devnet program" status="blocked" body="Configured program account is not deployed on devnet." />
            <StatusRow label="Live adapters" status="blocked" body="Jupiter, lending, AMM, and vault integrations are still mocked." />
          </div>
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader>
          <div>
            <p className="text-xs font-semibold uppercase text-[#7c8099]">Deployment details</p>
            <h2 className="mt-1 font-[var(--font-space)] text-2xl font-semibold">Configured addresses</h2>
          </div>
          <Rocket className="text-[#a99bff]" size={22} />
        </PanelHeader>
        <PanelBody>
          <FactGrid
            facts={[
              ["Cluster", routerConfig.cluster],
              ["RPC", routerConfig.rpcUrl],
              ["Program ID", routerConfig.settlementProgramId],
              ["Creator recipient", routerConfig.creatorFeeRecipient],
              ["Fee bps", String(routerConfig.feeBps)],
              ["Latest preflight", preflightResult?.blocker ?? preflightResult?.status ?? "not run in browser"],
            ]}
          />
          <div className="mt-5 rounded-[6px] border border-amber-400/30 bg-amber-400/10 p-4 text-sm leading-6 text-amber-200">
            Deployment was attempted, but the default devnet RPC stalled and the payer later read as underfunded on the responsive RPC. Do not claim testnet live until a program account and deployment signature are recorded.
          </div>
        </PanelBody>
      </Panel>
    </section>
  );
}

function DocsSection() {
  const commands = [
    "npm install",
    "npm run dev -- --hostname 127.0.0.1 --port 3100",
    "npm run typecheck && npm run lint && npm test",
    "npm run build && npm run e2e",
    "npm run check:actions http://127.0.0.1:3100",
    "npm run deploy:devnet",
  ];

  return (
    <section data-view-panel className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
      <Panel>
        <PanelHeader>
          <div>
            <p className="text-xs font-semibold uppercase text-[#7c8099]">Runbook</p>
            <h2 className="mt-1 font-[var(--font-space)] text-2xl font-semibold">Operator path to launch</h2>
          </div>
          <BookOpen className="text-[#a99bff]" size={22} />
        </PanelHeader>
        <PanelBody>
          <ol className="grid gap-3">
            {["Confirm payer balance on configured RPC.", "Deploy Anchor program and record signature.", "Initialize config PDA with fee and creator share.", "Run Action smoke against the deployed program.", "Enable signed transaction submission after preflight passes.", "Replace mock adapters with allowlisted venues."].map((step, index) => (
              <li key={step} className="grid grid-cols-[2rem_1fr] gap-3 rounded-[6px] border border-white/10 p-3">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-[#7c6cff]/10 text-sm font-bold text-[#a99bff]">{index + 1}</span>
                <span className="text-sm font-semibold leading-6 text-[#bcbfd2]">{step}</span>
              </li>
            ))}
          </ol>
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader>
          <div>
            <p className="text-xs font-semibold uppercase text-[#7c8099]">Commands</p>
            <h2 className="mt-1 font-[var(--font-space)] text-2xl font-semibold">Local verification</h2>
          </div>
          <TerminalSquare className="text-[#a99bff]" size={22} />
        </PanelHeader>
        <PanelBody>
          <div className="grid gap-2">
            {commands.map((command) => (
              <code key={command} className="block overflow-x-auto rounded-[5px] border border-white/10 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100">
                {command}
              </code>
            ))}
          </div>
        </PanelBody>
      </Panel>
    </section>
  );
}

const inputClass = "min-h-11 w-full rounded-[5px] border border-white/12 bg-[#0e0e1a] px-3 text-sm font-semibold text-[#edeef7] outline-none transition focus:border-[#7c6cff] focus:ring-2 focus:ring-[#7c6cff]/25";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-2 text-xs font-bold uppercase text-[#7c8099]">
      {label}
      {children}
    </label>
  );
}

function BrandMark() {
  return (
    <div className="relative grid h-10 w-10 place-items-center overflow-hidden rounded-[10px] border border-[#7c6cff]/40 bg-[#0e0e1a] shadow-[0_0_24px_-6px_rgba(124,108,255,0.7)]">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_120%,rgba(124,108,255,0.45),transparent_70%)]" />
      {/* concentric broadcast rings */}
      <span className="absolute h-7 w-7 rounded-full border border-[#7c6cff]/30" />
      <span className="absolute h-4 w-4 rounded-full border border-[#22d3ee]/40" />
      <span className="relative h-2 w-2 rounded-full bg-[#22d3ee] shadow-[0_0_10px_2px_rgba(34,211,238,0.8)]" />
    </div>
  );
}

function HeroMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[6px] border border-white/10 bg-white/[0.04] p-4">
      <span className="text-xs font-bold uppercase text-[#7c8099]">{label}</span>
      <strong className="mt-2 block font-mono text-lg leading-none text-[#edeef7]">{value}</strong>
    </div>
  );
}

function MetricCard({ label, value, tone = "slate" }: { label: string; value: string; tone?: "slate" | "amber" }) {
  return (
    <div className={cn("min-h-24 rounded-[6px] border p-4", tone === "amber" ? "border-amber-400/30 bg-amber-400/10" : "border-white/10 bg-[#0e0e1a]")}>
      <span className="text-xs font-bold uppercase text-[#7c8099]">{label}</span>
      <strong className="mt-3 block break-words font-mono text-xl leading-none text-[#edeef7]">{value}</strong>
    </div>
  );
}

function RouteNode({ title, detail, className }: { title: string; detail: string; className?: string }) {
  return (
    <div data-route-node className={cn("min-w-32 rounded-[6px] border border-white/15 bg-white/[0.05] p-3 backdrop-blur", className)}>
      <p className="text-xs font-semibold uppercase text-slate-300">{title}</p>
      <strong className="mt-1 block text-sm">{detail}</strong>
    </div>
  );
}

function FactGrid({ facts, className }: { facts: Array<[string, string]>; className?: string }) {
  return (
    <dl className={cn("grid overflow-hidden rounded-[6px] border border-white/10", className)}>
      {facts.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[0.42fr_0.58fr] gap-3 border-b border-white/10 p-3 last:border-b-0">
          <dt className="text-xs font-bold uppercase text-[#7c8099]">{label}</dt>
          <dd className="break-words font-mono text-xs font-semibold leading-5 text-[#d6d8e6]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function EmptyState({ title, body, icon: Icon }: { title: string; body: string; icon: typeof AlertTriangle }) {
  return (
    <div className="grid min-h-60 place-items-center rounded-[6px] border border-dashed border-white/12 bg-white/[0.04] p-6 text-center">
      <div>
        <Icon className="mx-auto text-[#5f6379]" size={32} />
        <strong className="mt-3 block">{title}</strong>
        <p className="mt-2 max-w-md text-sm leading-6 text-[#9a9eb4]">{body}</p>
      </div>
    </div>
  );
}

function StateIcon({ state }: { state: string }) {
  if (state === "passed" || state === "ready" || state === "signed") return <CheckCircle2 className="mt-1 text-emerald-400" size={20} />;
  if (state === "building" || state === "signing") return <Loader2 className="mt-1 animate-spin text-[#a99bff]" size={20} />;
  if (state === "failed" || state === "blocked" || state === "error") return <AlertTriangle className="mt-1 text-amber-300" size={20} />;
  return <CircleDot className="mt-1 text-[#5f6379]" size={20} />;
}

function StatusRow({ label, status, body }: { label: string; status: "pass" | "blocked"; body: string }) {
  return (
    <div className="grid grid-cols-[2rem_1fr] gap-3 rounded-[6px] border border-white/10 p-3">
      {status === "pass" ? <CheckCircle2 className="mt-1 text-emerald-400" size={20} /> : <AlertTriangle className="mt-1 text-amber-300" size={20} />}
      <div>
        <strong className="text-sm">{label}</strong>
        <p className="mt-1 text-sm leading-5 text-[#9a9eb4]">{body}</p>
      </div>
    </div>
  );
}

function signatureLabel(state: SignatureState): string {
  switch (state) {
    case "building":
      return "Building Action transaction";
    case "ready":
      return "Preflight passed";
    case "blocked":
      return "Preflight blocked signature";
    case "signing":
      return "Wallet approval requested";
    case "signed":
      return "Signed preview";
    case "error":
      return "Action needs attention";
    case "idle":
    default:
      return "Waiting for wallet preview";
  }
}

function base64ToBytes(value: string): Uint8Array {
  const binary = window.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
