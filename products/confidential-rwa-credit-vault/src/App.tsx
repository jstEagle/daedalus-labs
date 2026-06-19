import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileText,
  Landmark,
  LockKeyhole,
  Send,
  ShieldCheck,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { vaultConfig } from "../config/vault.config";
import type { PoolAssetConfig } from "../config/vault.config";
import {
  calculateWaterfall,
  evaluateTransferPolicy,
  formatMoney,
  formatPercent,
  getLaunchReadiness,
  getPoolSummary,
  mockCredentials,
  trancheSnapshots,
} from "../contracts/prototype/rwaVault";

type SigningState = "idle" | "pending" | "success" | "error";
type Role = "investor" | "issuer" | "auditor";

export function App() {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [slot, setSlot] = useState<number | null>(null);
  const [slotState, setSlotState] = useState<"loading" | "ready" | "error">("loading");
  const [selectedWallet, setSelectedWallet] = useState(mockCredentials[0].wallet);
  const [selectedTranche, setSelectedTranche] = useState(vaultConfig.tranches[0].id);
  const [transferAmount, setTransferAmount] = useState(250_000);
  const [activeRole, setActiveRole] = useState<Role>("investor");
  const [signingState, setSigningState] = useState<SigningState>("idle");
  const [signingMessage, setSigningMessage] = useState("No order submitted.");
  const [issuerApprovals, setIssuerApprovals] = useState<Record<string, "queued" | "approved">>(
    Object.fromEntries(vaultConfig.assets.map((asset) => [asset.id, "queued"])),
  );
  const [auditorPublished, setAuditorPublished] = useState(false);
  const [onboardingRequested, setOnboardingRequested] = useState(false);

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
  const selectedCredential = useMemo(
    () => mockCredentials.find((credential) => credential.wallet === selectedWallet) ?? mockCredentials[0],
    [selectedWallet],
  );
  const transferDecision = evaluateTransferPolicy({
    amountUsd: transferAmount,
    trancheId: selectedTranche,
    investor: selectedCredential,
    config: vaultConfig,
  });
  const selectedTrancheConfig = vaultConfig.tranches.find((tranche) => tranche.id === selectedTranche);
  const walletStatus = wallet.connecting
    ? "Connecting wallet..."
    : wallet.connected
      ? `Wallet ${wallet.publicKey?.toBase58().slice(0, 8)}... connected`
      : "Wallet connection required";
  const canSubmitOrder = wallet.connected && transferDecision.allowed && signingState !== "pending";
  const orderBlockReason = !wallet.connected
    ? "Connect a Solana devnet wallet before staging a subscription intent."
    : !transferDecision.allowed
      ? transferDecision.reason
      : "Intent signing is available; devnet transaction submission stays disabled until mints and escrow are deployed.";
  const pendingAssets = Object.values(issuerApprovals).filter((status) => status === "queued").length;

  async function submitInvestorOrder() {
    if (!canSubmitOrder) return;
    setSigningState("pending");
    setSigningMessage("Waiting for wallet signature...");

    try {
      if (!wallet.signMessage) {
        throw new Error("Connected wallet does not expose message signing in this browser.");
      }

      const message = new TextEncoder().encode(
        `VeilCredit ${selectedTranche} subscription ${transferAmount} ${vaultConfig.pool.id}`,
      );
      const signature = await wallet.signMessage(message);
      setSigningState("success");
      setSigningMessage(`Order staged with ${signature.length}-byte wallet signature.`);
    } catch (error) {
      setSigningState("error");
      setSigningMessage(error instanceof Error ? error.message : "Wallet signature failed.");
    }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#overview" aria-label="VeilCredit">
          <span className="brand-mark">
            <FileText size={20} />
          </span>
          <span>VeilCredit</span>
        </a>
        <nav className="nav" aria-label="Primary">
          <a href="#pool">Pool</a>
          <a href="#tranches">Tranches</a>
          <a href="#workflows">Workflows</a>
          <a href="#waterfall">Waterfall</a>
        </nav>
        <WalletMultiButton />
      </header>

      <section className="hero" id="overview">
        <div>
          <p className="eyebrow">Solana devnet private-credit vault prototype</p>
          <h1>Tokenized receivables with confidential balances and explicit compliance hooks.</h1>
          <p className="hero-copy">
            Investor subscriptions, issuer approvals, auditor disclosures, Token-2022 mint planning,
            and deterministic repayment waterfalls in one launch-facing workspace.
          </p>
        </div>
        <div className="hero-ledger" aria-label="Pool snapshot">
          <LedgerCell label="Pool NAV" value={formatMoney(pool.netAssetValueUsd)} />
          <LedgerCell label="Weighted maturity" value={`${pool.weightedMaturityDays} days`} />
          <LedgerCell label="Expected loss" value={formatPercent(pool.expectedLossBps)} />
          <LedgerCell
            label="Devnet slot"
            value={slotState === "loading" ? "Loading..." : slot?.toLocaleString() ?? "Unavailable"}
            tone={slotState === "error" ? "warning" : undefined}
          />
        </div>
      </section>

      <section className="status-strip" aria-label="Chain and deployment status">
        <StatusItem icon={<ShieldCheck size={18} />} label={walletStatus} />
        <StatusItem
          icon={<LockKeyhole size={18} />}
          label={`Confidential mint: ${vaultConfig.addresses.seniorTrancheMint ?? "pending devnet deploy"}`}
        />
        <StatusItem
          icon={<Landmark size={18} />}
          label={`Vault program: ${vaultConfig.addresses.rwaVaultProgram}`}
        />
      </section>

      <section className="panel-grid" id="pool">
        <article className="panel wide">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Issuer dashboard</p>
              <h2>{vaultConfig.pool.name}</h2>
            </div>
            <BadgeCheck className="icon-accent" />
          </div>
          <div className="metrics">
            <Metric label="Principal" value={formatMoney(pool.totalPrincipalUsd)} />
            <Metric label="Reserve" value={formatMoney(pool.reserveUsd)} />
            <Metric label="Advance rate" value={formatPercent(vaultConfig.pool.advanceRateBps)} />
            <Metric label="Delinquency" value={formatPercent(pool.delinquencyBps)} tone="warning" />
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Debtor class</th>
                  <th>Jurisdiction</th>
                  <th>Principal</th>
                  <th>Maturity</th>
                  <th>Status</th>
                  <th>Document hash</th>
                </tr>
              </thead>
              <tbody>
                {vaultConfig.assets.map((asset) => (
                  <AssetRow key={asset.id} asset={asset} reviewStatus={issuerApprovals[asset.id]} />
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="panel" id="tranches">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Investor view</p>
              <h2>Tranche tokens</h2>
            </div>
            <Banknote className="icon-accent" />
          </div>
          <div className="tranche-stack">
            {trancheSnapshots(vaultConfig).map((tranche) => (
              <button
                className={tranche.id === selectedTranche ? "tranche selected" : "tranche"}
                key={tranche.id}
                onClick={() => setSelectedTranche(tranche.id)}
                type="button"
              >
                <span>
                  <strong>{tranche.name}</strong>
                  <small>{tranche.seniority} - {tranche.lockupDays}d lockup</small>
                </span>
                <span>
                  <strong>{formatMoney(tranche.targetSizeUsd)}</strong>
                  <small>{formatPercent(tranche.couponBps)} coupon</small>
                </span>
              </button>
            ))}
          </div>
          <div className="extension-list">
            <span>Confidential transfers</span>
            <span>Transfer hook</span>
            <span>Default frozen accounts</span>
          </div>
        </article>
      </section>

      <section className="workflow-shell" id="workflows">
        <div className="role-tabs" role="tablist" aria-label="Vault workflows">
          {(["investor", "issuer", "auditor"] as const).map((role) => (
            <button
              aria-selected={activeRole === role}
              className={activeRole === role ? "role-tab active" : "role-tab"}
              key={role}
              onClick={() => setActiveRole(role)}
              role="tab"
              type="button"
            >
              {role}
            </button>
          ))}
        </div>

        {activeRole === "investor" && (
          <section className="panel-grid flush">
            <article className="panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">Transfer hook prototype</p>
                  <h2>Eligibility decision</h2>
                </div>
                {transferDecision.allowed ? (
                  <ClipboardCheck className="icon-accent" />
                ) : (
                  <AlertTriangle className="icon-danger" />
                )}
              </div>
              <label>
                Wallet credential
                <select value={selectedWallet} onChange={(event) => setSelectedWallet(event.target.value)}>
                  {mockCredentials.map((credential) => (
                    <option key={credential.wallet} value={credential.wallet}>
                      {credential.legalName} - {credential.status}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Subscription amount
                <input
                  type="number"
                  min="0"
                  step="50000"
                  value={transferAmount}
                  onChange={(event) => setTransferAmount(Number(event.target.value))}
                />
              </label>
              <div className={transferDecision.allowed ? "decision allow" : "decision deny"}>
                <strong>{transferDecision.allowed ? "Approved" : "Blocked"}</strong>
                <span>{transferDecision.reason}</span>
              </div>
              <ul className="policy-list">
                <li>Jurisdiction: {selectedCredential.jurisdiction}</li>
                <li>KYC status: {selectedCredential.status}</li>
                <li>Max concentration: {formatPercent(vaultConfig.pool.maxInvestorConcentrationBps)}</li>
                <li>Selected tranche: {selectedTrancheConfig?.name ?? "Unknown"}</li>
              </ul>
            </article>

            <article className="panel wide">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">Investor order ticket</p>
                  <h2>Subscription staging</h2>
                </div>
                <Send className="icon-accent" />
              </div>
              <div className="order-summary">
                <Metric label="Requested allocation" value={formatMoney(transferAmount)} />
                <Metric label="Tranche" value={selectedTrancheConfig?.symbol ?? "N/A"} />
                <Metric label="Wallet state" value={wallet.connected ? "Connected" : "Disconnected"} />
              </div>
              <div className={wallet.connected && transferDecision.allowed ? "empty-state notice" : "empty-state"}>
                {orderBlockReason}
              </div>
              {selectedCredential.status === "pending" && (
                <div className="inline-actions">
                  <span>This credential is pending issuer review.</span>
                  <button type="button" onClick={() => setOnboardingRequested(true)}>
                    Request onboarding review
                  </button>
                </div>
              )}
              {onboardingRequested && (
                <div className="decision allow">
                  <strong>Review requested</strong>
                  <span>Issuer queue updated locally for this prototype session.</span>
                </div>
              )}
              <button className="primary-action" disabled={!canSubmitOrder} onClick={submitInvestorOrder} type="button">
                <Send size={17} />
                <span>{signingState === "pending" ? "Waiting for signature" : "Sign subscription intent"}</span>
              </button>
              <div className={`signing-state ${signingState}`}>
                <strong>{signingStateLabel(signingState)}</strong>
                <span>{signingMessage}</span>
              </div>
            </article>
          </section>
        )}

        {activeRole === "issuer" && (
          <section className="panel-grid flush">
            <article className="panel wide">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">Issuer workflow</p>
                  <h2>Document and asset approval queue</h2>
                </div>
                <FileCheck2 className="icon-accent" />
              </div>
              <div className="queue-list">
                {vaultConfig.assets.map((asset) => (
                  <div className="queue-row" key={asset.id}>
                    <div>
                      <strong>{asset.id}</strong>
                      <span>{asset.debtorClass} - {asset.jurisdiction} - {asset.documentHash.slice(0, 18)}...</span>
                    </div>
                    <button
                      disabled={issuerApprovals[asset.id] === "approved"}
                      onClick={() => setIssuerApprovals((current) => ({ ...current, [asset.id]: "approved" }))}
                      type="button"
                    >
                      {issuerApprovals[asset.id] === "approved" ? "Approved" : "Approve"}
                    </button>
                  </div>
                ))}
              </div>
            </article>
            <article className="panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">Operational state</p>
                  <h2>Controls</h2>
                </div>
                <ShieldCheck className="icon-accent" />
              </div>
              <div className={pendingAssets === 0 ? "decision allow" : "decision deny"}>
                <strong>{pendingAssets === 0 ? "Ready to package" : `${pendingAssets} reviews pending`}</strong>
                <span>Mint and escrow deployment remain blocked until devnet payer funding is available.</span>
              </div>
              <ul className="policy-list">
                <li>Default account state: frozen</li>
                <li>Transfer fee: {formatPercent(vaultConfig.pool.transferFeeBps)}</li>
                <li>Management fee: {formatPercent(vaultConfig.pool.managementFeeBps)}</li>
              </ul>
            </article>
          </section>
        )}

        {activeRole === "auditor" && (
          <section className="panel-grid flush">
            <article className="panel wide">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">Auditor view</p>
                  <h2>Disclosure package</h2>
                </div>
                <CheckCircle2 className="icon-accent" />
              </div>
              <div className="audit-grid">
                <Metric label="Report scope" value="Pool level" />
                <Metric label="Confidential balances" value="Redacted" />
                <Metric label="Disclosure key" value={vaultConfig.addresses.auditorViewAuthority ?? "Pending"} />
              </div>
              <div className="audit-note">
                <strong>Latest pool report</strong>
                <span>
                  NAV {formatMoney(pool.netAssetValueUsd)}, expected loss {formatPercent(pool.expectedLossBps)},
                  delinquency {formatPercent(pool.delinquencyBps)}.
                </span>
              </div>
              <button className="primary-action" onClick={() => setAuditorPublished(true)} type="button">
                Publish auditor attestation
              </button>
              {auditorPublished && (
                <div className="decision allow">
                  <strong>Attestation staged</strong>
                  <span>Local report state updated. Devnet transaction remains pending deployment.</span>
                </div>
              )}
            </article>
            <article className="panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">Data room</p>
                  <h2>Document hashes</h2>
                </div>
                <FileText className="icon-accent" />
              </div>
              <div className="hash-list">
                {vaultConfig.assets.map((asset) => (
                  <code key={asset.id}>{asset.documentHash}</code>
                ))}
              </div>
            </article>
          </section>
        )}
      </section>

      <section className="panel-grid" id="waterfall">
        <article className="panel wide">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Repayment escrow</p>
              <h2>Waterfall simulation</h2>
            </div>
            <Landmark className="icon-accent" />
          </div>
              <div className="waterfall">
                {waterfall.distributions.map((distribution) => (
                  <div className="waterfall-row" key={distribution.recipient}>
                    <span>{distribution.recipient}</span>
                    <strong>{formatMoney(distribution.amountUsd)}</strong>
                  </div>
                ))}
              </div>
              <div className={waterfall.unpaidUsd > 0 ? "decision deny" : "decision allow"}>
                <strong>{waterfall.unpaidUsd > 0 ? "Payment shortfall" : "Waterfall satisfied"}</strong>
                <span>
                  {waterfall.unpaidUsd > 0
                    ? `${formatMoney(waterfall.unpaidUsd)} remains unpaid after this repayment.`
                    : "All scheduled fees, senior amounts, reserve top-up, and junior principal are covered."}
                </span>
              </div>
            </article>
            <article className="panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">Launch readiness</p>
                  <h2>Devnet status</h2>
                </div>
                <AlertTriangle className="icon-danger" />
              </div>
              <div className="readiness-list">
                {readiness.map((item) => (
                  <div className={`readiness-item ${item.state}`} key={item.label}>
                    <strong>{item.label}</strong>
                    <span>{item.state}</span>
                    <small>{item.detail}</small>
                  </div>
                ))}
              </div>
              <p className="launch-note">Not testnet live until program, mint, escrow, and transaction evidence is recorded.</p>
            </article>
          </section>
    </main>
  );
}

function AssetRow({ asset, reviewStatus }: { asset: PoolAssetConfig; reviewStatus: "queued" | "approved" }) {
  return (
    <tr>
      <td>{asset.id}</td>
      <td>{asset.debtorClass}</td>
      <td>{asset.jurisdiction}</td>
      <td>{formatMoney(asset.principalUsd)}</td>
      <td>{asset.maturityDays}d</td>
      <td>
        <span className={reviewStatus === "approved" ? "pill success" : "pill warning"}>{reviewStatus}</span>
      </td>
      <td>
        <code>{asset.documentHash.slice(0, 18)}...</code>
      </td>
    </tr>
  );
}

function LedgerCell({ label, value, tone }: { label: string; value: string; tone?: "warning" }) {
  return (
    <div className={tone === "warning" ? "ledger-cell warning" : "ledger-cell"}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: "warning" }) {
  return (
    <div className={tone === "warning" ? "metric warning" : "metric"}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function StatusItem({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <div>
      {icon}
      <span>{label}</span>
    </div>
  );
}

function signingStateLabel(state: SigningState) {
  switch (state) {
    case "pending":
      return "Signature pending";
    case "success":
      return "Order staged";
    case "error":
      return "Signature failed";
    default:
      return "Idle";
  }
}
