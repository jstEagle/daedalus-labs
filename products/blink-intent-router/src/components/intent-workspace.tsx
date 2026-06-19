"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { Transaction } from "@solana/web3.js";
import { AlertTriangle, CheckCircle2, Copy, ExternalLink, FileSignature, RefreshCcw, ShieldCheck, Zap } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { routerConfig } from "@/config/app.config";
import { buildQuote, defaultIntent, encodeIntentParams, getIntentReadiness, type IntentInput } from "@/lib/intent";
import type { ActionSimulation } from "@/lib/solana-action";

const tokenSymbols = routerConfig.supportedTokens.map((token) => token.symbol);
const initialRenderTime = new Date("2026-06-19T00:00:00.000Z");
type SignatureState = "idle" | "building" | "ready" | "signing" | "signed" | "error";

export function IntentWorkspace() {
  const wallet = useWallet();
  const [intent, setIntent] = useState<IntentInput>(defaultIntent());
  const [previewedTransaction, setPreviewedTransaction] = useState<Transaction | null>(null);
  const [preflightResult, setPreflightResult] = useState<ActionSimulation | null>(null);
  const [signatureState, setSignatureState] = useState<SignatureState>("idle");
  const [statusMessage, setStatusMessage] = useState("Connect a wallet to build the Action POST transaction.");
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState(routerConfig.baseUrl);
  const [refreshedAt, setRefreshedAt] = useState(initialRenderTime);
  const [now, setNow] = useState(initialRenderTime);
  const readiness = useMemo(() => getIntentReadiness(intent), [intent]);
  const quote = useMemo(() => {
    if (!readiness.ok) return null;
    return buildQuote(intent, refreshedAt);
  }, [intent, readiness.ok, refreshedAt]);
  const blinkUrl = useMemo(() => {
    return `${origin}/api/actions/intent?${encodeIntentParams(intent).toString()}`;
  }, [intent, origin]);
  const quoteExpired = quote ? new Date(quote.expiresAt).getTime() <= now.getTime() : false;
  const secondsUntilExpiry = quote ? Math.max(0, Math.ceil((new Date(quote.expiresAt).getTime() - now.getTime()) / 1000)) : 0;
  const previewDisabledReason = getPreviewDisabledReason({
    hasWallet: Boolean(wallet.publicKey),
    readinessOk: readiness.ok,
    quoteExpired,
    isBuilding: signatureState === "building",
  });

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

  function updateIntent<K extends keyof IntentInput>(key: K, value: IntentInput[K]) {
    setIntent((current) => ({ ...current, [key]: value }));
    setPreviewedTransaction(null);
    setPreflightResult(null);
    setSignatureState("idle");
    setStatusMessage("Intent changed. Refresh the wallet preview before signing.");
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
    setStatusMessage("Requesting Action POST transaction...");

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
      setSignatureState("ready");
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

    setSignatureState("signing");
    setStatusMessage("Waiting for wallet signature...");

    try {
      const signed = await wallet.signTransaction(previewedTransaction);
      setPreviewedTransaction(signed);
      setSignatureState("signed");
      setStatusMessage("Signed locally. Submission is disabled until the settlement program is deployed on devnet.");
    } catch (error) {
      setSignatureState("error");
      setStatusMessage(error instanceof Error ? error.message : "Wallet signature was rejected.");
    }
  }

  return (
    <main className="workspace">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">
            <span />
          </div>
          <div>
            <p className="eyebrow">Solana devnet</p>
            <h1>Blink Intent Router</h1>
          </div>
        </div>
        <WalletMultiButton />
      </header>

      <section className="quote-strip" aria-label="Quote summary">
        <Metric label="Best fill" value={quote ? `${quote.expectedOutput} ${intent.outputToken}` : "Unavailable"} />
        <Metric label="Min output" value={quote ? `${quote.minOutput} ${intent.outputToken}` : "Fix intent"} />
        <Metric label="Fee" value={`${routerConfig.feeBps} bps`} />
        <Metric label="Expires" value={quote ? (quoteExpired ? "Expired" : `${secondsUntilExpiry}s`) : "-"} />
      </section>

      <section className="status-band" aria-live="polite">
        <div className={readiness.ok ? "status-dot success-bg" : "status-dot warning-bg"} />
        <div>
          <strong>{readiness.ok && !quoteExpired ? "Intent ready for wallet preview" : "Intent needs attention"}</strong>
          <p>
            {quoteExpired
              ? "Quote expired. Refresh before signing."
              : readiness.ok
              ? "This build returns deterministic mock routes and a route-commitment transaction. Devnet submission stays disabled until deployment evidence exists."
              : readiness.errors.join(" ")}
          </p>
          {readiness.warnings.map((warning) => (
            <p className="warning-text" key={warning}>
              {warning}
            </p>
          ))}
        </div>
      </section>

      <section className="main-grid">
        <form className="panel builder" onSubmit={(event) => event.preventDefault()}>
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Intent builder</p>
              <h2>Compile a shareable execution link</h2>
            </div>
            <Zap size={20} />
          </div>

          <label>
            Intent type
            <select value={intent.intentType} onChange={(event) => updateIntent("intentType", event.target.value as IntentInput["intentType"])}>
              <option value="swap">Swap</option>
              <option value="limit-buy">Limit buy</option>
              <option value="vault-deposit">Vault deposit</option>
              <option value="repay-loan">Repay loan</option>
            </select>
          </label>

          <div className="field-row">
            <label>
              Input
              <select value={intent.inputToken} onChange={(event) => updateIntent("inputToken", event.target.value)}>
                {tokenSymbols.map((symbol) => (
                  <option key={symbol} value={symbol}>
                    {symbol}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Output
              <select value={intent.outputToken} onChange={(event) => updateIntent("outputToken", event.target.value)}>
                {tokenSymbols.map((symbol) => (
                  <option key={symbol} value={symbol}>
                    {symbol}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="field-row">
            <label>
              Amount
              <input type="number" min="0" step="0.01" value={intent.amount} onChange={(event) => updateIntent("amount", Number(event.target.value))} />
            </label>
            <label>
              Slippage bps
              <input type="number" min="1" max="500" value={intent.slippageBps} onChange={(event) => updateIntent("slippageBps", Number(event.target.value))} />
            </label>
          </div>

          {intent.intentType === "limit-buy" ? (
            <label>
              Limit price
              <input type="number" min="0" step="0.01" value={intent.limitPrice ?? ""} onChange={(event) => updateIntent("limitPrice", event.target.value === "" ? undefined : Number(event.target.value))} />
            </label>
          ) : null}

          <div className="field-row">
            <label>
              Expiry minutes
              <input type="number" min="1" max="240" value={intent.expiryMinutes} onChange={(event) => updateIntent("expiryMinutes", Number(event.target.value))} />
            </label>
            <label>
              Creator
              <input value={intent.creator} onChange={(event) => updateIntent("creator", event.target.value)} />
            </label>
          </div>

          <fieldset>
            <legend>Allowed venues</legend>
            <div className="venue-grid">
              {routerConfig.allowedVenues.map((venue) => (
                <label className="check" key={venue}>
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
        </form>

        <aside className="panel execution">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Action preview</p>
              <h2>Wallet-visible route facts</h2>
            </div>
            <ShieldCheck size={20} />
          </div>

          <div className="route-card">
            <div>
              <p className="eyebrow">Solver</p>
              <strong>{quote?.solver ?? "Unavailable"}</strong>
            </div>
            <ol>
              {(quote?.route ?? ["Fix intent inputs"]).map((hop) => (
                <li key={hop}>{hop}</li>
              ))}
            </ol>
          </div>

          <dl className="fact-list">
            <div>
              <dt>Route hash</dt>
              <dd>{quote ? `${quote.routeHash.slice(0, 24)}...` : "-"}</dd>
            </div>
            <div>
              <dt>Settlement program</dt>
              <dd>{routerConfig.settlementProgramId.slice(0, 12)}...</dd>
            </div>
            <div>
              <dt>Priority fee</dt>
              <dd>{routerConfig.priorityFeeMicroLamports} micro-lamports/CU</dd>
            </div>
            <div>
              <dt>Simulation</dt>
              <dd className={quote?.simulation === "passed" ? "success" : "warning-text"}>{quote?.simulation ?? "not run"}</dd>
            </div>
            <div>
              <dt>Preflight</dt>
              <dd className={preflightResult?.status === "passed" ? "success" : preflightResult ? "warning-text" : undefined}>
                {preflightResult ? preflightResult.status : "not run"}
              </dd>
            </div>
            <div>
              <dt>Quote state</dt>
              <dd className={quoteExpired ? "warning-text" : "success"}>{quote ? (quoteExpired ? "expired" : "fresh") : "unavailable"}</dd>
            </div>
            <div>
              <dt>Wallet</dt>
              <dd>{wallet.publicKey ? wallet.publicKey.toBase58() : "Not connected"}</dd>
            </div>
          </dl>

          <div className="blink-box">
            <p>{blinkUrl}</p>
            <button type="button" onClick={copyBlink} aria-label="Copy Blink URL">
              <Copy size={16} />
            </button>
            <a href={blinkUrl} target="_blank" rel="noreferrer" aria-label="Open Blink Action">
              <ExternalLink size={16} />
            </a>
          </div>
          <p className="microcopy">{copied ? "Blink URL copied." : "Action link supports GET metadata and POST transaction construction."}</p>

          <button className="primary-action" type="button" onClick={refreshQuote}>
            <RefreshCcw size={16} />
            Preview route
          </button>
        </aside>
      </section>

      <section className="panel signature-panel" aria-label="Wallet signing workflow">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Wallet signature</p>
            <h2>Build and sign the same transaction returned by the Blink</h2>
          </div>
          {signatureState === "signed" ? <CheckCircle2 size={20} /> : signatureState === "error" ? <AlertTriangle size={20} /> : <FileSignature size={20} />}
        </div>
        <div className="signature-grid">
          <div className={`signature-state state-${signatureState}`}>
            <strong>{signatureLabel(signatureState)}</strong>
            <p>{statusMessage}</p>
          </div>
          <div className="fact-list compact">
            <div>
              <dt>RPC</dt>
              <dd>{routerConfig.rpcUrl}</dd>
            </div>
            <div>
              <dt>Instructions</dt>
              <dd>{previewedTransaction ? previewedTransaction.instructions.length : "-"}</dd>
            </div>
            <div>
              <dt>Preflight result</dt>
              <dd className={preflightResult?.status === "passed" ? "success" : preflightResult ? "warning-text" : undefined}>
                {preflightResult?.blocker ?? preflightResult?.error ?? preflightResult?.status ?? "Run wallet preview"}
              </dd>
            </div>
            <div>
              <dt>Signature mode</dt>
              <dd>Local preview only</dd>
            </div>
            <div>
              <dt>Submit state</dt>
              <dd>Disabled until devnet deployment</dd>
            </div>
          </div>
          <div className="signature-actions">
            <button
              className="secondary-action"
              type="button"
              onClick={buildWalletPreview}
              disabled={Boolean(previewDisabledReason)}
              title={previewDisabledReason ?? "Build the transaction returned by Action POST"}
            >
              {signatureState === "building" ? "Building..." : "Build transaction"}
            </button>
            <button className="primary-action" type="button" onClick={signPreview} disabled={!previewedTransaction || signatureState === "signing"}>
              {signatureState === "signing" ? "Signing..." : "Sign intent"}
            </button>
            <button className="secondary-action" type="button" disabled title="Requires deployed devnet settlement program">
              Submit signed transaction
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}

function getPreviewDisabledReason(args: {
  hasWallet: boolean;
  readinessOk: boolean;
  quoteExpired: boolean;
  isBuilding: boolean;
}): string | null {
  if (args.isBuilding) return "Building transaction";
  if (!args.readinessOk) return "Fix intent inputs before building a wallet preview";
  if (args.quoteExpired) return "Quote expired. Refresh before signing.";
  if (!args.hasWallet) return null;
  return null;
}

function base64ToBytes(value: string): Uint8Array {
  const binary = window.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function signatureLabel(state: SignatureState): string {
  switch (state) {
    case "building":
      return "Building Action transaction";
    case "ready":
      return "Ready for signature";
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
