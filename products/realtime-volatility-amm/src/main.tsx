import React from "react";
import ReactDOM from "react-dom/client";
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  CircleDollarSign,
  Gauge,
  PlugZap,
  Power,
  RadioTower,
  ReceiptText,
  RefreshCw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Wallet,
  XCircle,
} from "lucide-react";
import { appConfig, markets } from "./config";
import {
  collateralRequired,
  fromProgramAmount,
  programCollateralRequired,
  quoteFillBlockers,
  quoteSeries,
  settlementValue,
  tradeInputBlockers,
} from "./lib/amm";
import { buildTradeInstructionPlan, tokenProgramId } from "./lib/instructions";
import { buildOracleAdapter } from "./lib/oracle";
import { getBrowserWallet } from "./wallet";
import type { OptionSide, OracleSnapshot, Quote, VaultState } from "./types";
import "./styles.css";

type OracleMode = "fresh" | "stale" | "wide";
type TradeStatus = "idle" | "connecting" | "reserved" | "settled" | "error";

const market = markets[0];
const oracleAdapter = buildOracleAdapter();

export function App() {
  const [slot, setSlot] = React.useState(1_920_000);
  const [oracleMode, setOracleMode] = React.useState<OracleMode>("fresh");
  const [walletAddress, setWalletAddress] = React.useState<string | null>(null);
  const [walletMessage, setWalletMessage] = React.useState("Connect Phantom to prepare a devnet transaction.");
  const [tradeStatus, setTradeStatus] = React.useState<TradeStatus>("idle");
  const [tradeMessage, setTradeMessage] = React.useState("Select a strike, confirm slippage, then reserve a quote.");
  const [side, setSide] = React.useState<OptionSide>("call");
  const [expiry, setExpiry] = React.useState(market.expiries[0]);
  const [selectedStrike, setSelectedStrike] = React.useState(market.strikes[3] ?? market.strikes[0]);
  const [quantity, setQuantity] = React.useState(2);
  const [maxSlippageBps, setMaxSlippageBps] = React.useState(75);
  const [settlementSpot, setSettlementSpot] = React.useState(market.spotPrice);
  const [reservedQuote, setReservedQuote] = React.useState<Quote | null>(null);
  const [vault, setVault] = React.useState<VaultState>({
    totalCollateral: 1_250_000,
    reservedCollateral: 328_400,
    openInterest: 2_812,
    netDelta: -184.2,
  });

  const oracle = React.useMemo(() => buildOracleSnapshot(slot, oracleMode), [oracleMode, slot]);
  const quotes = React.useMemo<Quote[]>(
    () =>
      market.strikes.map((strike) =>
        quoteSeries({ symbol: market.symbol, side, strike, expiry }, market, oracle, vault, slot),
      ),
    [expiry, oracle, side, slot, vault],
  );
  const selectedQuote = quotes.find((quote) => quote.series.strike === selectedStrike) ?? quotes[0];
  const limitPrice = roundCurrency(selectedQuote.ask * (1 + maxSlippageBps / 10_000));
  const requiredCollateral = collateralRequired(selectedQuote.series, quantity);
  const freeCollateral = Math.max(0, vault.totalCollateral - vault.reservedCollateral);
  const blockers = [
    ...tradeInputBlockers(quantity, freeCollateral, requiredCollateral),
    ...quoteFillBlockers(selectedQuote, slot, maxSlippageBps, limitPrice),
  ];
  if (!walletAddress) blockers.push("Wallet is not connected.");
  const tradeable = blockers.length === 0;
  const programCollateral = programCollateralRequired(
    selectedQuote.series,
    quantity,
    market.priceScale,
    market.quantityScale,
  );
  const premium = roundCurrency(selectedQuote.ask * quantity);
  const expiryPayout = roundCurrency(settlementValue(selectedQuote.series, settlementSpot) * quantity);
  const estimatedPnl = roundCurrency(expiryPayout - premium);
  const instructionPlan = React.useMemo(
    () =>
      buildTradeInstructionPlan({
        market,
        quote: selectedQuote,
        oracle,
        quantity,
        limitPrice,
        maxSlippageBps,
        expirySpot: settlementSpot,
        walletAddress,
        deployedProgram: appConfig.deployedProgram,
      }),
    [limitPrice, maxSlippageBps, oracle, quantity, selectedQuote, settlementSpot, walletAddress],
  );

  React.useEffect(() => {
    setSelectedStrike((current) => (market.strikes.includes(current) ? current : market.strikes[0]));
    setReservedQuote(null);
    setTradeStatus("idle");
    setTradeMessage("Series changed. Select a quote and reserve again.");
  }, [expiry, side]);

  async function connectWallet() {
    setTradeStatus("connecting");
    setWalletMessage("Requesting wallet connection...");
    const wallet = getBrowserWallet();
    if (!wallet) {
      setTradeStatus("error");
      setWalletMessage("No browser Solana wallet detected. Install Phantom or open a wallet-enabled browser.");
      window.open("https://phantom.app/", "_blank", "noopener,noreferrer");
      return;
    }

    try {
      const response = await wallet.connect();
      setWalletAddress(response.publicKey.toBase58());
      setWalletMessage("Wallet connected. Quotes are ready for a devnet transaction preview.");
      setTradeStatus("idle");
    } catch (error) {
      setTradeStatus("error");
      setWalletMessage(error instanceof Error ? error.message : "Wallet connection rejected.");
    }
  }

  async function disconnectWallet() {
    const wallet = getBrowserWallet();
    await wallet?.disconnect().catch(() => undefined);
    setWalletAddress(null);
    setWalletMessage("Wallet disconnected. Connect Phantom to reserve a quote.");
    setReservedQuote(null);
    setTradeStatus("idle");
  }

  function reserveQuote() {
    if (blockers.length > 0) {
      setTradeStatus("error");
      setTradeMessage(blockers[0]);
      return;
    }
    setVault((current) => ({
      ...current,
      reservedCollateral: roundCurrency(current.reservedCollateral + requiredCollateral),
      openInterest: current.openInterest + quantity,
      netDelta: roundCurrency(current.netDelta - selectedQuote.delta * quantity),
    }));
    setReservedQuote(selectedQuote);
    setTradeStatus("reserved");
    setTradeMessage("Quote reserved locally. Submit the matching Anchor instruction after devnet deploy.");
  }

  function settleReservedQuote() {
    if (!reservedQuote) return;
    const collateral = collateralRequired(reservedQuote.series, quantity);
    setVault((current) => ({
      ...current,
      totalCollateral: roundCurrency(Math.max(0, current.totalCollateral - expiryPayout)),
      reservedCollateral: roundCurrency(Math.max(0, current.reservedCollateral - collateral)),
      openInterest: Math.max(0, current.openInterest - quantity),
      netDelta: roundCurrency(current.netDelta + reservedQuote.delta * quantity),
    }));
    setTradeStatus("settled");
    setTradeMessage("Settlement preview applied locally. On-chain settlement requires a deployed devnet program.");
    setReservedQuote(null);
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">V</div>
          <div>
            <h1>Volta</h1>
            <span>{appConfig.solanaCluster} volatility AMM</span>
          </div>
        </div>
        <div className="topbar-actions">
          <FreshnessTimer validUntilSlot={selectedQuote.validUntilSlot} slot={slot} />
          <button className="icon-button" type="button" onClick={() => setSlot((value) => value + 1)} title="Advance slot">
            <RefreshCw size={16} />
          </button>
          <button className="wallet-button" type="button" onClick={walletAddress ? disconnectWallet : connectWallet}>
            {walletAddress ? <Power size={16} /> : <Wallet size={16} />}
            {walletAddress ? compactAddress(walletAddress) : "Connect wallet"}
          </button>
        </div>
      </header>

      <section className="control-strip">
        <div className="metric-block">
          <span>Oracle</span>
          <strong>${oracle.price.toFixed(4)}</strong>
          <small>{oracle.confidenceBps} bps confidence</small>
        </div>
        <div className="metric-block">
          <span>Status</span>
          <strong className={tradeable ? "ok" : "danger"}>{tradeable ? "Quote valid" : "Trading paused"}</strong>
          <small>slot {slot.toLocaleString()}</small>
        </div>
        <div className="segmented" aria-label="Option side">
          <button className={side === "call" ? "active" : ""} type="button" onClick={() => setSide("call")}>
            Calls
          </button>
          <button className={side === "put" ? "active" : ""} type="button" onClick={() => setSide("put")}>
            Puts
          </button>
        </div>
        <select value={expiry} onChange={(event) => setExpiry(event.target.value)} aria-label="Expiry">
          {market.expiries.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </section>

      <section className="scenario-strip" aria-label="Oracle scenario">
        <button className={oracleMode === "fresh" ? "active" : ""} type="button" onClick={() => setOracleMode("fresh")}>
          <RadioTower size={16} />
          Fresh oracle
        </button>
        <button className={oracleMode === "stale" ? "active danger-mode" : ""} type="button" onClick={() => setOracleMode("stale")}>
          <AlertTriangle size={16} />
          Stale oracle
        </button>
        <button className={oracleMode === "wide" ? "active danger-mode" : ""} type="button" onClick={() => setOracleMode("wide")}>
          <XCircle size={16} />
          Wide confidence
        </button>
      </section>

      <section className="workspace">
        <div className="option-chain">
          <div className="section-heading">
            <div>
              <h2>Option Chain</h2>
              <p>
                {market.baseAsset} weekly {side}s, fully collateralized prototype
              </p>
            </div>
            <ShieldCheck size={20} />
          </div>
          <table>
            <thead>
              <tr>
                <th>Strike</th>
                <th>Bid</th>
                <th>Ask</th>
                <th>IV</th>
                <th>Delta</th>
                <th>Gamma</th>
                <th>Settle @ spot</th>
                <th>State</th>
              </tr>
            </thead>
            <tbody>
              {quotes.map((quote) => {
                const rowBlockers = quoteFillBlockers(quote, slot, maxSlippageBps, quote.ask);
                const selected = quote.series.strike === selectedQuote.series.strike;
                return (
                  <tr
                    className={selected ? "selected-row" : ""}
                    key={`${quote.series.side}-${quote.series.strike}`}
                    onClick={() => setSelectedStrike(quote.series.strike)}
                  >
                    <td className="strike">
                      <button type="button">${quote.series.strike}</button>
                    </td>
                    <td>${quote.bid.toFixed(3)}</td>
                    <td>${quote.ask.toFixed(3)}</td>
                    <td>{(quote.iv * 100).toFixed(1)}%</td>
                    <td>{quote.delta.toFixed(3)}</td>
                    <td>{quote.gamma.toFixed(4)}</td>
                    <td>${settlementValue(quote.series, oracle.price).toFixed(2)}</td>
                    <td>
                      <span className={`pill ${rowBlockers.length > 0 ? "bad" : "good"}`}>
                        {rowBlockers.length > 0 ? "Paused" : "Live"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <aside className="trade-panel">
          <PanelCard icon={<Send size={18} />} label="Quote Ticket">
            <Metric label="Series" value={`${selectedQuote.series.side.toUpperCase()} ${selectedQuote.series.strike} ${expiry}`} />
            <Metric label="Ask premium" value={`$${selectedQuote.ask.toFixed(4)}`} />
            <Metric label="Quantity" value={quantity.toString()} />
            <label className="field">
              <span>Contracts</span>
              <input min="1" max="50" type="number" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} />
            </label>
            <label className="field">
              <span>Max slippage</span>
              <input
                min="0"
                max="500"
                step="5"
                type="number"
                value={maxSlippageBps}
                onChange={(event) => setMaxSlippageBps(Number(event.target.value))}
              />
            </label>
            <Metric label="Limit price" value={`$${limitPrice.toFixed(4)}`} />
            <Metric label="Premium due" value={`$${premium.toFixed(2)}`} />
            <Metric label="Vault collateral lock" value={`$${requiredCollateral.toLocaleString()}`} />
            <div className="instruction-preview" aria-label="Anchor instruction preview">
              <span>{instructionPlan.reserveQuote.instruction}</span>
              <code>
                strike={instructionPlan.reserveQuote.args.strike_price} qty=
                {instructionPlan.reserveQuote.args.quantity} limit={instructionPlan.reserveQuote.args.taker_limit_premium}
              </code>
              <small>Program collateral: {programCollateral.toLocaleString()} units (${fromProgramAmount(programCollateral, market.priceScale).toLocaleString()})</small>
              <small>{instructionPlan.reserveQuote.blocker ?? "Ready to sign with connected wallet."}</small>
            </div>
            <div className="instruction-preview collateral-preview" aria-label="SPL collateral transfer preview">
              <span>SPL {instructionPlan.collateralTransfer.movement}</span>
              <code>
                mint={instructionPlan.collateralTransfer.mint.slice(0, 6)}... amount=
                {instructionPlan.collateralTransfer.amountBaseUnits}
              </code>
              <small>Token program: {tokenProgramId().slice(0, 10)}...</small>
              <small>{instructionPlan.collateralTransfer.blocker ?? "Collateral transfer can be bundled with reserve_quote."}</small>
            </div>
            <StateNotice blockers={blockers} tradeStatus={tradeStatus} message={tradeMessage} />
            <button className="primary-action" type="button" disabled={!tradeable} onClick={reserveQuote}>
              <Send size={16} />
              Reserve quote
            </button>
          </PanelCard>

          <PanelCard icon={<ReceiptText size={18} />} label="Settlement">
            <label className="field">
              <span>Expiry spot</span>
              <input
                min="90"
                max="220"
                step="0.25"
                type="number"
                value={settlementSpot}
                onChange={(event) => setSettlementSpot(Number(event.target.value))}
              />
            </label>
            <Metric label="Intrinsic payout" value={`$${expiryPayout.toFixed(2)}`} />
            <Metric label="Estimated PnL" value={`$${estimatedPnl.toFixed(2)}`} />
            <button className="secondary-action" type="button" disabled={!reservedQuote} onClick={settleReservedQuote}>
              <CheckCircle2 size={16} />
              Settle option
            </button>
          </PanelCard>
        </aside>
      </section>

      <section className="dashboard-grid">
        <PanelCard icon={<Gauge size={18} />} label="LP Vault">
          <Metric label="Collateral" value={`$${vault.totalCollateral.toLocaleString()}`} />
          <Metric label="Reserved" value={`$${vault.reservedCollateral.toLocaleString()}`} />
          <Metric label="Free collateral" value={`$${freeCollateral.toLocaleString()}`} />
          <Metric label="Open interest" value={vault.openInterest.toLocaleString()} />
          <Metric label="Net delta" value={vault.netDelta.toFixed(1)} />
          <input
            type="range"
            min="100000"
            max="950000"
            value={vault.reservedCollateral}
            onChange={(event) => setVault((current) => ({ ...current, reservedCollateral: Number(event.target.value) }))}
            aria-label="Reserved collateral"
          />
        </PanelCard>

        <PanelCard icon={<Activity size={18} />} label="IV Surface">
          <div className="surface-grid">
            {quotes.map((quote) => (
              <div key={`surface-${quote.series.strike}`} style={{ height: `${34 + quote.iv * 55}px` }}>
                <span>{(quote.iv * 100).toFixed(0)}</span>
              </div>
            ))}
          </div>
        </PanelCard>

        <PanelCard icon={<PlugZap size={18} />} label="Program">
          <Metric label="Program ID" value={appConfig.programId.slice(0, 10) + "..."} />
          <Metric label="Cluster" value={appConfig.solanaCluster} />
          <Metric label="Program state" value={appConfig.deployedProgram ? "Devnet deployed" : "Deploy blocked"} />
          <Metric label="Oracle adapter" value="Mock Pyth -> Pyth feed" />
          <Metric label="Pyth feed" value={market.pythPriceAccountDevnet.slice(0, 10) + "..."} />
          <Metric label="Collateral mint" value={market.collateralMint.slice(0, 10) + "..."} />
          <Metric label="Price scale" value={`1e${Math.log10(market.priceScale)}`} />
          <Metric label="Wallet" value={walletAddress ? compactAddress(walletAddress) : "Not connected"} />
          <p className="panel-note">{walletMessage}</p>
        </PanelCard>

        <PanelCard icon={<SlidersHorizontal size={18} />} label="Risk Checks">
          <Metric label="Oracle stale limit" value={`${market.staleAfterSlots} slots`} />
          <Metric label="Quote TTL" value={`${market.validQuoteSlots} slots`} />
          <Metric label="Confidence cap" value={`${market.oracleConfidenceBpsLimit} bps`} />
          <Metric label="Inventory load" value={`${selectedQuote.inventoryBps} bps`} />
          <div className="risk-row">
            <ArrowUpDown size={16} />
            <span>Quote valid until slot {selectedQuote.validUntilSlot.toLocaleString()}</span>
          </div>
        </PanelCard>
      </section>
    </main>
  );
}

function buildOracleSnapshot(slot: number, mode: OracleMode): OracleSnapshot {
  const fresh = oracleAdapter.latest(market, slot);
  if (mode === "stale") {
    return { ...fresh, slot: slot - market.staleAfterSlots - 3 };
  }
  if (mode === "wide") {
    return { ...fresh, confidenceBps: market.oracleConfidenceBpsLimit + 18 };
  }
  return fresh;
}

function FreshnessTimer({ validUntilSlot, slot }: { validUntilSlot: number; slot: number }) {
  const remaining = Math.max(0, validUntilSlot - slot);
  return (
    <div className={`freshness ${remaining === 0 ? "expired" : ""}`}>
      <CircleDollarSign size={15} />
      <span>{remaining} slots</span>
    </div>
  );
}

function StateNotice({ blockers, tradeStatus, message }: { blockers: string[]; tradeStatus: TradeStatus; message: string }) {
  if (blockers.length > 0) {
    return (
      <div className="state-notice error">
        <AlertTriangle size={16} />
        <span>{blockers[0]}</span>
      </div>
    );
  }

  return (
    <div className={`state-notice ${tradeStatus}`}>
      {tradeStatus === "reserved" || tradeStatus === "settled" ? <CheckCircle2 size={16} /> : <ShieldCheck size={16} />}
      <span>{message}</span>
    </div>
  );
}

function PanelCard({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <section className="panel-card">
      <div className="panel-title">
        {icon}
        <h3>{label}</h3>
      </div>
      {children}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function compactAddress(address: string): string {
  return `${address.slice(0, 4)}...${address.slice(-4)}`;
}

function roundCurrency(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

const rootElement = document.getElementById("root");
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
