"use client";

import {
  AlertTriangle,
  ArrowDownToLine,
  BadgeDollarSign,
  Check,
  CircleSlash,
  DatabaseZap,
  Gauge,
  Landmark,
  Link2,
  LockKeyhole,
  RefreshCcw,
  ShieldCheck,
  TrendingUp,
  Wallet
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { defaultContracts, hyperEvmTestnet } from "@/src/config/chains";
import { hyperCoreReaderConfig } from "@/src/config/reader";
import { traderProfiles, type TraderProfile } from "@/src/config/traders";
import { formatBps, readHyperCorePositions, type HyperCorePosition } from "@/src/lib/hypercoreReader";
import { connectInjectedWallet, type WalletState } from "@/src/lib/wallet";

type SigningState = "idle" | "connecting" | "ready" | "error" | "success";
type Role = "underwriter" | "depositor" | "trader";
type Tranche = "senior" | "junior";

const vaultMetrics = {
  liquidity: "$1.0M",
  approvedCapacity: "$285K",
  openDebt: "$120K",
  covenantPassRate: "1 / 3"
};

export default function Home() {
  const [wallet, setWallet] = useState<WalletState>({ address: null, chainId: null, client: null });
  const [positions, setPositions] = useState<HyperCorePosition[]>([]);
  const [positionsState, setPositionsState] = useState<"loading" | "ready" | "error">("loading");
  const [selectedTrader, setSelectedTrader] = useState<TraderProfile>(traderProfiles[0]);
  const [signingState, setSigningState] = useState<SigningState>("idle");
  const [role, setRole] = useState<Role>("underwriter");
  const [tranche, setTranche] = useState<Tranche>("senior");
  const [message, setMessage] = useState("Connect an EVM wallet to prepare a HyperEVM testnet transaction.");

  useEffect(() => {
    readHyperCorePositions()
      .then((snapshots) => {
        setPositions(snapshots);
        setPositionsState(snapshots.length > 0 ? "ready" : "error");
      })
      .catch(() => {
        setPositions([]);
        setPositionsState("error");
      });
  }, []);

  const selectedPosition = useMemo(
    () => positions.find((position) => position.trader === selectedTrader.address),
    [positions, selectedTrader.address]
  );

  const canSubmit = wallet.address && signingState !== "connecting" && selectedTrader.covenantState !== "breached";
  const roleAction = getRoleAction(role, selectedTrader, tranche);

  async function connectWallet() {
    setSigningState("connecting");
    setMessage("Requesting wallet connection and HyperEVM testnet network setup.");
    try {
      const connected = await connectInjectedWallet();
      setWallet(connected);
      setSigningState("ready");
      setMessage("Wallet connected on HyperEVM testnet. Transactions are staged because contracts are not deployed yet.");
    } catch (error) {
      setSigningState("error");
      setMessage(error instanceof Error ? error.message : "Wallet connection failed.");
    }
  }

  function submitRoleAction() {
    if (!wallet.address) {
      setSigningState("error");
      setMessage("Connect a wallet before preparing this transaction.");
      return;
    }
    if (selectedTrader.covenantState === "breached") {
      setSigningState("error");
      setMessage("Covenant breached. Allocation, draw, and approval actions are disabled until the line is reviewed.");
      return;
    }
    setSigningState("success");
    setMessage(`${roleAction.success} Contract addresses are still pending testnet deployment.`);
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="mark" aria-hidden="true">
            <span />
          </div>
          <div>
            <strong>MeritLine</strong>
            <small>HyperCore credit underwriting</small>
          </div>
        </div>
        <button className="walletButton" type="button" onClick={connectWallet} disabled={signingState === "connecting"}>
          <Wallet size={16} />
          {wallet.address ? shortAddress(wallet.address) : signingState === "connecting" ? "Connecting" : "Connect"}
        </button>
      </header>

      <section className="hero">
        <div>
          <p className="eyebrow">HyperEVM testnet · chain {hyperEvmTestnet.id}</p>
          <h1>Trader credit lines with covenant-gated capital.</h1>
          <p className="lede">
            Approve strategy-specific lines, split depositor exposure by tranche, and block new drawdowns when mocked HyperCore risk data breaches policy.
          </p>
        </div>
        <div className="heroMetrics">
          <Metric label="Vault liquidity" value={vaultMetrics.liquidity} tone="good" />
          <Metric label="Approved capacity" value={vaultMetrics.approvedCapacity} tone="info" />
          <Metric label="Covenants clear" value={vaultMetrics.covenantPassRate} tone="watch" />
        </div>
      </section>

      <section className="readiness">
        <StateTile icon={<Wallet size={16} />} label="Wallet" value={wallet.address ? shortAddress(wallet.address) : "Not connected"} state={wallet.address ? "ready" : "blocked"} />
        <StateTile icon={<DatabaseZap size={16} />} label="HyperCore reader" value={positionsState === "ready" ? "Mock adapter loaded" : positionsState === "loading" ? "Loading" : "Unavailable"} state={positionsState === "ready" ? "ready" : "blocked"} />
        <StateTile icon={<LockKeyhole size={16} />} label="Contracts" value={defaultContracts.creditVault ? "Configured" : "Deployment pending"} state={defaultContracts.creditVault ? "ready" : "blocked"} />
        <StateTile icon={<ShieldCheck size={16} />} label="Reader path" value={hyperCoreReaderConfig.productionPromotionPath.join(" -> ")} state="blocked" />
        <StateTile icon={<TrendingUp size={16} />} label="Open debt" value={vaultMetrics.openDebt} state="ready" />
      </section>

      <section className="grid">
        <aside className="panel traderList">
          <div className="panelHeader">
            <h2>Trader Queue</h2>
            <RefreshCcw size={16} />
          </div>
          {traderProfiles.length === 0 ? (
            <EmptyState title="No traders queued" body="Approved trader attestations will appear here after indexing." />
          ) : (
            traderProfiles.map((trader) => (
              <button
                type="button"
                key={trader.address}
                className={`traderRow ${selectedTrader.address === trader.address ? "active" : ""}`}
                onClick={() => setSelectedTrader(trader)}
              >
                <span>
                  <strong>{trader.label}</strong>
                  <small>{shortAddress(trader.address)} · {trader.markets.join(", ")}</small>
                </span>
                <RiskPill state={trader.covenantState} />
              </button>
            ))
          )}
        </aside>

        <section className="panel detail">
          <div className="panelHeader">
            <div>
              <h2>{selectedTrader.label}</h2>
              <p>{selectedTrader.covenantSummary}</p>
            </div>
            <span className="score">{selectedTrader.meritScore}</span>
          </div>
          <div className="metrics">
            <Metric label="30d realized PnL" value={selectedTrader.realizedPnl30d} tone={selectedTrader.realizedPnl30d.startsWith("-") ? "danger" : "good"} />
            <Metric label="Max drawdown" value={selectedTrader.maxDrawdown} tone={selectedTrader.covenantState === "breached" ? "danger" : "watch"} />
            <Metric label="Time in market" value={selectedTrader.timeInMarket} tone="info" />
            <Metric label="Proposed line" value={selectedTrader.proposedLine} tone="gold" />
          </div>
          <div className="covenants">
            <Covenant icon={<Gauge size={17} />} label="Max leverage" value="<= 300.0%" actual={selectedPosition ? formatBps(selectedPosition.leverageBps) : "Loading"} state={covenantState(selectedPosition, "leverage")} />
            <Covenant icon={<Landmark size={17} />} label="Single-market cap" value="$250K" actual={selectedPosition ? `$${selectedPosition.notionalUsd.toLocaleString()}` : "Loading"} state={covenantState(selectedPosition, "exposure")} />
            <Covenant icon={<ShieldCheck size={17} />} label="Liquidation buffer" value=">= 15.0%" actual={selectedPosition ? formatBps(selectedPosition.liquidationBufferBps) : "Loading"} state={covenantState(selectedPosition, "buffer")} />
            <Covenant icon={<CircleSlash size={17} />} label="Daily loss stop" value="$5K" actual={selectedPosition ? `$${selectedPosition.dailyPnlUsd.toLocaleString()}` : "Loading"} state={covenantState(selectedPosition, "loss")} />
          </div>
        </section>

        <section className="panel actionPanel">
          <div className="panelHeader">
            <h2>Action Console</h2>
            <BadgeDollarSign size={16} />
          </div>
          <div className="segmented" role="tablist" aria-label="User role">
            {(["underwriter", "depositor", "trader"] as Role[]).map((item) => (
              <button key={item} type="button" className={role === item ? "active" : ""} onClick={() => setRole(item)}>
                {item}
              </button>
            ))}
          </div>
          {role === "depositor" ? (
            <div className="trancheSwitch" aria-label="Tranche">
              <button type="button" className={tranche === "senior" ? "active" : ""} onClick={() => setTranche("senior")}>Senior</button>
              <button type="button" className={tranche === "junior" ? "active" : ""} onClick={() => setTranche("junior")}>Junior</button>
            </div>
          ) : null}
          <div className={`status ${signingState}`}>
            {signingState === "success" ? <Check size={18} /> : signingState === "error" ? <AlertTriangle size={18} /> : <LockKeyhole size={18} />}
            <span>{message}</span>
          </div>
          <dl className="terms">
            <div><dt>Network</dt><dd>{hyperEvmTestnet.name}</dd></div>
            <div><dt>Role action</dt><dd>{roleAction.label}</dd></div>
            <div><dt>Amount</dt><dd>{roleAction.amount}</dd></div>
            <div><dt>Reader</dt><dd>{selectedPosition?.source ?? "loading"}</dd></div>
            <div><dt>Freshness</dt><dd>{hyperCoreReaderConfig.freshnessSeconds}s max</dd></div>
            <div><dt>Explorer</dt><dd><a href={hyperEvmTestnet.blockExplorers.default.url}>Open <Link2 size={13} /></a></dd></div>
          </dl>
          <button className="primary" type="button" onClick={submitRoleAction} disabled={!canSubmit}>
            <ArrowDownToLine size={16} />
            {roleAction.cta}
          </button>
          <p className="notice">
            This is testnet-ready UI only: contract addresses are unset until a funded deployer broadcasts the HyperEVM deployment script. Reader promotion requires signed Info API evidence or a verified precompile/CoreWriter adapter.
          </p>
        </section>
      </section>
    </main>
  );
}

function getRoleAction(role: Role, trader: TraderProfile, tranche: Tranche) {
  if (role === "underwriter") {
    return {
      label: "Approve covenant line",
      amount: trader.proposedLine,
      cta: trader.covenantState === "breached" ? "Line Blocked" : "Approve Line",
      success: `Approval prepared for ${trader.proposedLine}.`
    };
  }
  if (role === "trader") {
    return {
      label: "Request draw",
      amount: trader.requestedDraw,
      cta: trader.covenantState === "breached" ? "Draw Blocked" : "Request Draw",
      success: `Draw request prepared for ${trader.requestedDraw}.`
    };
  }
  return {
    label: `Deposit ${tranche} tranche`,
    amount: tranche === "senior" ? trader.seniorCapacity : trader.juniorCapacity,
    cta: "Stage Deposit",
    success: `${tranche === "senior" ? "Senior" : "Junior"} tranche deposit staged.`
  };
}

function covenantState(position: HyperCorePosition | undefined, key: "leverage" | "exposure" | "buffer" | "loss") {
  if (!position) return "loading";
  if (key === "leverage") return position.leverageBps > 30_000 ? "breach" : position.leverageBps > 28_000 ? "watch" : "clear";
  if (key === "exposure") return position.notionalUsd > 250_000 ? "breach" : position.notionalUsd > 200_000 ? "watch" : "clear";
  if (key === "buffer") return position.liquidationBufferBps < 1_500 ? "breach" : position.liquidationBufferBps < 1_800 ? "watch" : "clear";
  return position.dailyPnlUsd < -5_000 ? "breach" : position.dailyPnlUsd < -3_500 ? "watch" : "clear";
}

function Metric({ label, value, tone }: { label: string; value: string; tone: "good" | "watch" | "info" | "gold" | "danger" }) {
  return (
    <div className={`metric ${tone}`}>
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}

function Covenant({ icon, label, value, actual, state }: { icon: React.ReactNode; label: string; value: string; actual: string; state: string }) {
  return (
    <div className={`covenant ${state}`}>
      {icon}
      <span>{label}</span>
      <strong>{actual}</strong>
      <small>{value}</small>
    </div>
  );
}

function StateTile({ icon, label, value, state }: { icon: React.ReactNode; label: string; value: string; state: "ready" | "blocked" }) {
  return (
    <div className={`stateTile ${state}`}>
      {icon}
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="emptyState">
      <strong>{title}</strong>
      <span>{body}</span>
    </div>
  );
}

function RiskPill({ state }: { state: TraderProfile["covenantState"] }) {
  return <span className={`risk ${state}`}>{state}</span>;
}

function shortAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
