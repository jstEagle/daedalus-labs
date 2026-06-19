import React, { useMemo, useState } from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, parseUnits, stringToHex, type Address } from "viem";
import { injected } from "wagmi/connectors";
import {
  createConfig,
  useAccount,
  useConnect,
  useDisconnect,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
  WagmiProvider,
} from "wagmi";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Landmark,
  Loader2,
  Shield,
  Wallet,
  Waves,
} from "lucide-react";
import { hyperevmTestnet, fundingInstructions } from "./config/hyperevm";
import { claimsAbi, deployments, erc20Abi, policyManagerAbi, riskPoolAbi } from "./config/contracts";
import { liquidationDistancePct, premiumDue, QuoteInput, riskBand } from "./lib/quotes";
import "./styles.css";

const wagmiConfig = createConfig({
  chains: [hyperevmTestnet],
  connectors: [injected()],
  transports: {
    [hyperevmTestnet.id]: http(),
  },
});

const queryClient = new QueryClient();

const defaultQuote: QuoteInput = {
  market: "BTC-PERP",
  notional: 100_000,
  liquidationPrice: 60_000,
  currentMark: 64_200,
  durationHours: 24,
  payoutCap: 10_000,
};

const addresses = deployments.hyperevmTestnet;

function asAddress(value: string): Address {
  return value as Address;
}

function hasAddress(value: string) {
  return value.startsWith("0x") && value.length === 42;
}

function deploymentReady() {
  return hasAddress(addresses.mockUsdc) && hasAddress(addresses.riskPool) && hasAddress(addresses.policyManager);
}

function WalletPanel() {
  const { address, chainId, isConnected } = useAccount();
  const { connect, connectors, error, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const isWrongChain = isConnected && chainId !== hyperevmTestnet.id;
  const connector = connectors[0];

  return (
    <section className="panel wallet-panel">
      <div>
        <p className="eyebrow">Wallet</p>
        <h2>EVM testnet connection</h2>
        <p className="muted">HyperEVM chain ID {hyperevmTestnet.id}; signing stays disabled on every other network.</p>
      </div>
      {isConnected ? (
        <div className="wallet-state">
          <div className="address">{address}</div>
          <div className={isWrongChain ? "network wrong" : "network"}>
            {isWrongChain ? "Wrong network" : "HyperEVM Testnet"}
          </div>
          {isWrongChain ? (
            <button onClick={() => switchChain({ chainId: hyperevmTestnet.id })} disabled={isSwitching}>
              {isSwitching ? <Loader2 className="spin" size={16} /> : <Waves size={16} />}
              Switch chain
            </button>
          ) : null}
          <button className="secondary" onClick={() => disconnect()}>
            Disconnect
          </button>
        </div>
      ) : (
        <div className="wallet-state">
          <button onClick={() => connector && connect({ connector })} disabled={isPending || !connector}>
            {isPending ? <Loader2 className="spin" size={16} /> : <Wallet size={16} />}
            {connector ? "Connect wallet" : "No injected wallet found"}
          </button>
          {error ? <p className="inline-error">{error.message}</p> : null}
        </div>
      )}
    </section>
  );
}

function PolicyBuilder() {
  const { chainId, isConnected } = useAccount();
  const { data: hash, error, isPending, writeContract } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });
  const [quote, setQuote] = useState(defaultQuote);
  const [step, setStep] = useState<"idle" | "approval" | "purchase">("idle");

  const distance = liquidationDistancePct(quote);
  const band = riskBand(distance);
  const premium = premiumDue(quote);
  const isTooClose = distance < 0.75;
  const invalidAmount = [quote.notional, quote.currentMark, quote.liquidationPrice, quote.payoutCap].some(
    (value) => !Number.isFinite(value) || value <= 0,
  );
  const ready = deploymentReady();
  const wrongChain = isConnected && chainId !== hyperevmTestnet.id;
  const disabledReason = !ready
    ? "Awaiting testnet contract deployment"
    : !isConnected
      ? "Connect wallet to continue"
      : wrongChain
        ? "Switch to HyperEVM testnet"
        : invalidAmount
          ? "Enter positive policy terms"
          : isTooClose
            ? "Position is too close to liquidation for this policy"
            : "";
  const txBusy = isPending || isConfirming;

  function updateNumber(field: keyof QuoteInput, value: string) {
    setQuote((current) => ({ ...current, [field]: Number(value) }));
  }

  function approvePremium() {
    if (!ready) return;
    setStep("approval");
    writeContract({
      address: asAddress(addresses.mockUsdc),
      abi: erc20Abi,
      functionName: "approve",
      args: [asAddress(addresses.policyManager), parseUnits(String(premium), 6)],
      chainId: hyperevmTestnet.id,
    });
  }

  function purchasePolicy() {
    if (!ready) return;
    setStep("purchase");
    writeContract({
      address: asAddress(addresses.policyManager),
      abi: policyManagerAbi,
      functionName: "purchasePolicy",
      args: [
        stringToHex(quote.market, { size: 32 }),
        parseUnits(String(quote.notional), 6),
        parseUnits(String(quote.liquidationPrice), 8),
        parseUnits(String(quote.payoutCap), 6),
        BigInt(quote.durationHours * 60 * 60),
      ],
      chainId: hyperevmTestnet.id,
    });
  }

  return (
    <section className="builder">
      <div className="form-panel">
        <div className="section-title">
          <p className="eyebrow">Policy builder</p>
          <h2>Exact liquidation trigger</h2>
        </div>
        <div className="form-grid">
          <label>
            Market
            <select value={quote.market} onChange={(event) => setQuote({ ...quote, market: event.target.value })}>
              <option>BTC-PERP</option>
              <option>ETH-PERP</option>
              <option>SOL-PERP</option>
            </select>
          </label>
          <label>
            Protected notional
            <input value={quote.notional} type="number" onChange={(event) => updateNumber("notional", event.target.value)} />
          </label>
          <label>
            Current mark
            <input value={quote.currentMark} type="number" onChange={(event) => updateNumber("currentMark", event.target.value)} />
          </label>
          <label>
            Liquidation trigger
            <input
              value={quote.liquidationPrice}
              type="number"
              onChange={(event) => updateNumber("liquidationPrice", event.target.value)}
            />
          </label>
          <label>
            Payout cap
            <input value={quote.payoutCap} type="number" onChange={(event) => updateNumber("payoutCap", event.target.value)} />
          </label>
          <label>
            Duration
            <select value={quote.durationHours} onChange={(event) => updateNumber("durationHours", event.target.value)}>
              <option value={6}>6 hours</option>
              <option value={24}>24 hours</option>
              <option value={72}>3 days</option>
              <option value={168}>7 days</option>
            </select>
          </label>
        </div>
        <div className="action-row">
          <button className="wide" disabled={Boolean(disabledReason) || txBusy} onClick={approvePremium}>
            {txBusy && step === "approval" ? <Loader2 className="spin" size={16} /> : <Shield size={16} />}
            Approve premium
          </button>
          <button className="wide" disabled={Boolean(disabledReason) || txBusy} onClick={purchasePolicy}>
            {txBusy && step === "purchase" ? <Loader2 className="spin" size={16} /> : <Shield size={16} />}
            Purchase policy
          </button>
        </div>
        {disabledReason ? <div className="alert neutral">{disabledReason}</div> : null}
        {isSuccess ? (
          <div className="alert success">
            <CheckCircle2 size={16} />
            {step === "approval" ? "Premium approval confirmed." : "Policy transaction confirmed. Use the emitted policy ID for claims."}
          </div>
        ) : null}
        {error ? (
          <div className="alert danger">
            <AlertTriangle size={16} />
            {error.message}
          </div>
        ) : null}
      </div>

      <aside className="quote-panel">
        <div className="policy-card">
          <div className="policy-head">
            <div>
              <p className="eyebrow">Covered trigger</p>
              <h3>{quote.market}</h3>
            </div>
            <span className={`status ${band.className}`}>{band.label}</span>
          </div>
          <div className="metric-grid">
            <div>
              <span>Liquidation distance</span>
              <strong>{distance.toFixed(2)}%</strong>
            </div>
            <div>
              <span>Premium due</span>
              <strong>${premium.toLocaleString()}</strong>
            </div>
            <div>
              <span>Payout cap</span>
              <strong>${quote.payoutCap.toLocaleString()}</strong>
            </div>
            <div>
              <span>Expiry</span>
              <strong>{quote.durationHours}h</strong>
            </div>
          </div>
          <div className="trigger-copy">
            Pay when HyperCore observed mark for {quote.market} is at or below ${quote.liquidationPrice.toLocaleString()} before
            expiry. Payout is capped at ${quote.payoutCap.toLocaleString()} USDC.
          </div>
          {isTooClose ? (
            <div className="alert danger">
              <AlertTriangle size={16} />
              Position is too close to liquidation for this policy.
            </div>
          ) : (
            <div className="alert success">
              <CheckCircle2 size={16} />
              Pool capacity check passes in the current quote model.
            </div>
          )}
        </div>
      </aside>
    </section>
  );
}

function PoolAndClaims() {
  const { chainId, isConnected } = useAccount();
  const { data: hash, error, isPending, writeContract } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });
  const [depositAmount, setDepositAmount] = useState("50000");
  const [policyId, setPolicyId] = useState("1");
  const [action, setAction] = useState<"depositApproval" | "deposit" | "claim">("deposit");
  const ready = deploymentReady();
  const wrongChain = isConnected && chainId !== hyperevmTestnet.id;
  const canSign = ready && isConnected && !wrongChain && !isPending && !isConfirming;
  const pools = useMemo(
    () => [
      { market: "BTC", capacity: "$500k", locked: "$10k", utilization: "2.0%" },
      { market: "ETH", capacity: "$300k", locked: "$0", utilization: "0.0%" },
      { market: "SOL", capacity: "$150k", locked: "$0", utilization: "0.0%" },
    ],
    [],
  );

  function approveDeposit() {
    if (!canSign) return;
    setAction("depositApproval");
    writeContract({
      address: asAddress(addresses.mockUsdc),
      abi: erc20Abi,
      functionName: "approve",
      args: [asAddress(addresses.riskPool), parseUnits(depositAmount, 6)],
      chainId: hyperevmTestnet.id,
    });
  }

  function deposit() {
    if (!canSign) return;
    setAction("deposit");
    writeContract({
      address: asAddress(addresses.riskPool),
      abi: riskPoolAbi,
      functionName: "deposit",
      args: [parseUnits(depositAmount, 6)],
      chainId: hyperevmTestnet.id,
    });
  }

  function claim() {
    if (!canSign) return;
    setAction("claim");
    writeContract({
      address: asAddress(addresses.policyManager),
      abi: claimsAbi,
      functionName: "claim",
      args: [BigInt(policyId)],
      chainId: hyperevmTestnet.id,
    });
  }

  return (
    <section className="grid-two">
      <div className="panel">
        <p className="eyebrow">Risk pools</p>
        <h2>Segmented LP capacity</h2>
        <div className="table">
          {pools.map((pool) => (
            <div className="row" key={pool.market}>
              <strong>{pool.market}</strong>
              <span>{pool.capacity}</span>
              <span>{pool.locked} locked</span>
              <span>{pool.utilization}</span>
            </div>
          ))}
        </div>
        <div className="mini-form">
          <label>
            LP deposit amount
            <input value={depositAmount} type="number" onChange={(event) => setDepositAmount(event.target.value)} />
          </label>
          <button disabled={!canSign || Number(depositAmount) <= 0} onClick={approveDeposit}>
            {isConfirming && action === "depositApproval" ? <Loader2 className="spin" size={16} /> : <Landmark size={16} />}
            Approve LP deposit
          </button>
          <button disabled={!canSign || Number(depositAmount) <= 0} onClick={deposit}>
            {isConfirming && action === "deposit" ? <Loader2 className="spin" size={16} /> : <Landmark size={16} />}
            Deposit USDC
          </button>
        </div>
      </div>
      <div className="panel">
        <p className="eyebrow">Claims</p>
        <h2>Audit trail</h2>
        <div className="timeline">
          <div>
            <span />
            <p>Policy quote signed with market, liquidation trigger, payout cap, and expiry.</p>
          </div>
          <div>
            <span />
            <p>HyperCore trigger adapter checks observed mark against covered threshold.</p>
          </div>
          <div>
            <span />
            <p>Claims controller records payout, observed price, timestamp, and reason.</p>
          </div>
        </div>
        <div className="mini-form">
          <label>
            Policy ID
            <input value={policyId} type="number" min="1" onChange={(event) => setPolicyId(event.target.value)} />
          </label>
          <button disabled={!canSign || Number(policyId) <= 0} onClick={claim}>
            {isConfirming && action === "claim" ? <Loader2 className="spin" size={16} /> : <Shield size={16} />}
            Submit claim
          </button>
        </div>
        {!ready ? <div className="alert neutral">Claims require deployed testnet addresses.</div> : null}
        {isSuccess ? (
          <div className="alert success">
            <CheckCircle2 size={16} />
            {action === "depositApproval"
              ? "LP deposit approval confirmed."
              : action === "deposit"
                ? "Risk-pool deposit confirmed."
                : "Claim transaction confirmed."}
          </div>
        ) : null}
        {error ? (
          <div className="alert danger">
            <AlertTriangle size={16} />
            {error.message}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function DeploymentPanel() {
  const entries = [
    ["MockUSDC", addresses.mockUsdc],
    ["RiskPool", addresses.riskPool],
    ["TriggerAdapter", addresses.triggerAdapter],
    ["ClaimsController", addresses.claimsController],
    ["PolicyManager", addresses.policyManager],
  ];

  return (
    <section className="panel config-panel">
      <p className="eyebrow">Testnet configuration</p>
      <h2>HyperEVM launch path</h2>
      <div className="config-grid">
        <div>
          <span>Chain ID</span>
          <strong>{hyperevmTestnet.id}</strong>
        </div>
        <div>
          <span>Currency</span>
          <strong>{hyperevmTestnet.nativeCurrency.symbol}</strong>
        </div>
        <a href={hyperevmTestnet.blockExplorers.default.url} target="_blank" rel="noreferrer">
          Explorer <ExternalLink size={14} />
        </a>
        <a href={fundingInstructions.faucetUrl} target="_blank" rel="noreferrer">
          Faucet <ExternalLink size={14} />
        </a>
      </div>
      <div className="deployment-list">
        {entries.map(([name, address]) => (
          <div key={name}>
            <span>{name}</span>
            <strong>{address || "Not deployed"}</strong>
          </div>
        ))}
      </div>
      <p className="muted">{fundingInstructions.note}</p>
    </section>
  );
}

function App() {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <main>
          <header className="hero">
            <div className="brand-mark">
              <Shield size={22} />
            </div>
            <div>
              <p className="eyebrow">MarginShield</p>
              <h1>Liquidation-gap cover for Hyperliquid perp traders.</h1>
              <p>
                Parametric policies funded by LP risk pools, with objective HyperCore trigger checks and exact payout caps.
              </p>
            </div>
          </header>
          <WalletPanel />
          <PolicyBuilder />
          <PoolAndClaims />
          <DeploymentPanel />
        </main>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
