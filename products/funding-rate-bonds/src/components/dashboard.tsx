"use client";

import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BadgeDollarSign,
  CheckCircle2,
  Clock3,
  Landmark,
  LineChart,
  Plug,
  RefreshCcw,
  ShieldCheck,
  Wallet
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { type Address, isAddress, parseUnits } from "viem";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useReadContract,
  useSwitchChain,
  useWriteContract
} from "wagmi";
import {
  basisVaultAddress,
  collateralAddress,
  defaultSeriesId,
  ERC20_APPROVE_ABI,
  fundingAdapterAddress,
  noteIssuerAddress,
  NOTE_ISSUER_ABI
} from "@/config/contracts";
import { hyperevmTestnet, productConfig } from "@/config/hyperevm";
import "./dashboard.css";

const maturities = [
  { label: "14D", coupon: "4.9%", fixedBid: "4.5%", floatAsk: "1.8x" },
  { label: "30D", coupon: "6.5%", fixedBid: "6.1%", floatAsk: "2.3x" },
  { label: "60D", coupon: "7.8%", fixedBid: "7.2%", floatAsk: "2.9x" },
  { label: "90D", coupon: "8.6%", fixedBid: "7.9%", floatAsk: "3.4x" }
];

const riskRows = [
  ["Reserve threshold", "2.50%", "Issuance pauses below threshold"],
  ["Basis drift", "0.18%", "Adapter-reported delta gap"],
  ["Collateral utilization", "41%", "Low leverage launch setting"],
  ["Funding sign risk", "Active", "Funding can flip negative"]
] as const;

const portfolioRows = [
  ["Fixed note", "ccFIX", "Principal + 6.50% coupon", "Redeems at maturity"],
  ["Floating token", "ccFLT", "Residual funding pool", "Redeems after fixed"]
] as const;

const deploymentRows = [
  ["Collateral", collateralAddress],
  ["Funding adapter", fundingAdapterAddress],
  ["Basis vault", basisVaultAddress],
  ["Note issuer", noteIssuerAddress]
] as const;

type TxAction = "approve" | "issue" | "redeemFixed" | "redeemFloating" | null;

export function Dashboard() {
  const [principal, setPrincipal] = useState("1000");
  const [receiverSplit, setReceiverSplit] = useState<"same" | "split">("same");
  const [floatingReceiver, setFloatingReceiver] = useState("");
  const [riskMode, setRiskMode] = useState<"fixed" | "floating">("fixed");
  const [pendingAction, setPendingAction] = useState<TxAction>(null);
  const account = useAccount();
  const { connect, connectors, isPending: isConnecting } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const { writeContract, isPending: isSigning, data: txHash, error } =
    useWriteContract();

  const principalUnits = useMemo(
    () => parsePrincipalUnits(principal),
    [principal]
  );
  const connectedToTarget = account.chainId === hyperevmTestnet.id;
  const firstConnector = connectors[0];
  const splitReceiverValid =
    receiverSplit === "same" || isAddress(floatingReceiver);
  const hasDeployment =
    Boolean(noteIssuerAddress) &&
    Boolean(collateralAddress) &&
    defaultSeriesId !== null;
  const hasValidPrincipal = principalUnits > 0n;
  const canTransact =
    Boolean(account.address) &&
    connectedToTarget &&
    hasDeployment &&
    hasValidPrincipal &&
    splitReceiverValid;
  const allowanceRead = useReadContract({
    address: collateralAddress ?? undefined,
    abi: ERC20_APPROVE_ABI,
    functionName: "allowance",
    args:
      account.address && noteIssuerAddress
        ? [account.address, noteIssuerAddress]
        : undefined,
    chainId: hyperevmTestnet.id,
    query: {
      enabled:
        Boolean(account.address) &&
        connectedToTarget &&
        Boolean(collateralAddress) &&
        Boolean(noteIssuerAddress)
    }
  });
  const approvedAmount =
    typeof allowanceRead.data === "bigint" ? allowanceRead.data : 0n;
  const allowanceCoversPrincipal = approvedAmount >= principalUnits;
  const allowanceUnknown =
    canTransact && allowanceRead.isLoading && !allowanceCoversPrincipal;
  const canApprove =
    canTransact &&
    Boolean(collateralAddress) &&
    !allowanceCoversPrincipal &&
    !allowanceRead.isLoading;
  const canIssue =
    canTransact &&
    Boolean(noteIssuerAddress) &&
    allowanceCoversPrincipal &&
    pendingAction !== "approve";
  const canRedeem = canTransact && Boolean(noteIssuerAddress);

  useEffect(() => {
    if (!isSigning) {
      setPendingAction(null);
    }
  }, [isSigning, txHash, error]);

  const projected = useMemo(() => {
    const amount = Number(principal || "0");
    return {
      fixedCoupon: (amount * 0.065).toLocaleString(undefined, {
        maximumFractionDigits: 2
      }),
      floatingBase: (amount * 0.22).toLocaleString(undefined, {
        maximumFractionDigits: 2
      }),
      principal: amount.toLocaleString(undefined, { maximumFractionDigits: 2 })
    };
  }, [principal]);

  function approveCollateral() {
    if (!collateralAddress || !noteIssuerAddress) return;
    setPendingAction("approve");
    writeContract({
      address: collateralAddress,
      abi: ERC20_APPROVE_ABI,
      functionName: "approve",
      args: [noteIssuerAddress, principalUnits],
      chainId: hyperevmTestnet.id
    });
  }

  function issueNote() {
    if (
      !account.address ||
      !noteIssuerAddress ||
      defaultSeriesId === null ||
      !splitReceiverValid
    ) {
      return;
    }

    const resolvedFloatingReceiver =
      receiverSplit === "same"
        ? account.address
        : (floatingReceiver as Address);

    setPendingAction("issue");
    writeContract({
      address: noteIssuerAddress,
      abi: NOTE_ISSUER_ABI,
      functionName: "issue",
      args: [
        BigInt(defaultSeriesId),
        principalUnits,
        account.address,
        resolvedFloatingReceiver
      ],
      chainId: hyperevmTestnet.id
    });
  }

  function redeemFixed() {
    if (!noteIssuerAddress || defaultSeriesId === null) return;
    setPendingAction("redeemFixed");
    writeContract({
      address: noteIssuerAddress,
      abi: NOTE_ISSUER_ABI,
      functionName: "redeemFixed",
      args: [BigInt(defaultSeriesId), principalUnits],
      chainId: hyperevmTestnet.id
    });
  }

  function redeemFloating() {
    if (!noteIssuerAddress || defaultSeriesId === null) return;
    setPendingAction("redeemFloating");
    writeContract({
      address: noteIssuerAddress,
      abi: NOTE_ISSUER_ABI,
      functionName: "redeemFloating",
      args: [BigInt(defaultSeriesId), principalUnits],
      chainId: hyperevmTestnet.id
    });
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="mark" aria-hidden="true">
            <LineChart size={22} />
          </div>
          <div>
            <div className="brand">CurveCarry</div>
            <div className="subhead">HyperEVM funding-rate notes</div>
          </div>
        </div>

        <div className="wallet-zone">
          <div className="network-pill">
            <Activity size={16} />
            {productConfig.chain.name}
          </div>
          {account.address ? (
            <>
              {!connectedToTarget ? (
                <button
                  className="button secondary"
                  onClick={() => switchChain({ chainId: hyperevmTestnet.id })}
                  disabled={isSwitching}
                >
                  <Plug size={16} />
                  Switch
                </button>
              ) : null}
              <button className="button ghost" onClick={() => disconnect()}>
                <Wallet size={16} />
                {shortAddress(account.address)}
              </button>
            </>
          ) : (
            <button
              className="button primary"
              onClick={() =>
                firstConnector ? connect({ connector: firstConnector }) : null
              }
              disabled={isConnecting || !firstConnector}
            >
              <Wallet size={16} />
              {isConnecting ? "Connecting" : "Connect"}
            </button>
          )}
        </div>
      </header>

      <section className="hero-band">
        <div className="hero-copy">
          <p className="eyebrow">ETH-PERP / 30D senior fixed note</p>
          <h1>Issue funding cashflows as fixed and floating claims.</h1>
          <p>
            Deposit collateral into a basis vault, receive a senior fixed coupon
            note, and route residual funding to a floating tranche.
          </p>
        </div>
        <div className="quote-strip" aria-label="Current note terms">
          <Metric label="Fixed coupon" value="6.50%" tone="gold" />
          <Metric label="Maturity" value="30D" />
          <Metric label="Reserve" value="2.50%" tone="green" />
          <Metric label="Basis drift" value="0.18%" tone="blue" />
        </div>
      </section>

      <section className="workspace">
        <div className="panel issuance">
          <div className="section-title">
            <Landmark size={18} />
            <h2>Issue Note</h2>
          </div>

          <label className="field">
            <span>Principal</span>
            <div className="amount-input">
              <input
                inputMode="decimal"
                value={principal}
                onChange={(event) => setPrincipal(event.target.value)}
              />
              <span>mock USDC</span>
            </div>
          </label>

          <div className="segmented" aria-label="Tranche receiver">
            <button
              className={receiverSplit === "same" ? "active" : ""}
              onClick={() => setReceiverSplit("same")}
            >
              Same wallet
            </button>
            <button
              className={receiverSplit === "split" ? "active" : ""}
              onClick={() => setReceiverSplit("split")}
            >
              Split later
            </button>
          </div>

          {receiverSplit === "split" ? (
            <label className="field receiver-field">
              <span>Floating receiver</span>
              <input
                value={floatingReceiver}
                onChange={(event) => setFloatingReceiver(event.target.value)}
                placeholder="0x..."
                spellCheck={false}
              />
            </label>
          ) : null}

          <div className="settlement-grid">
            <div>
              <span>Fixed claim</span>
              <strong>{projected.principal}</strong>
              <small>principal plus {projected.fixedCoupon} coupon</small>
            </div>
            <div>
              <span>Floating residual</span>
              <strong>{projected.floatingBase}</strong>
              <small>illustrative residual pool sensitivity</small>
            </div>
          </div>

          {!hasDeployment ? (
            <div className="notice warning">
              <AlertTriangle size={18} />
              Testnet deployment addresses are pending in
              config/deployments.testnet.json.
            </div>
          ) : null}
          {!account.address ? (
            <div className="notice info">
              <Wallet size={18} />
              Connect an EVM wallet to issue on HyperEVM testnet.
            </div>
          ) : null}
          {account.address && !connectedToTarget ? (
            <div className="notice warning">
              <Plug size={18} />
              Switch to HyperEVM testnet before signing.
            </div>
          ) : null}
          {receiverSplit === "split" && !splitReceiverValid ? (
            <div className="notice danger">
              <AlertTriangle size={18} />
              Enter a valid EVM address for the floating receiver.
            </div>
          ) : null}
          {allowanceUnknown ? (
            <div className="notice info">
              <RefreshCcw size={18} />
              Checking mock USDC allowance for the note issuer.
            </div>
          ) : null}
          {canTransact && !allowanceCoversPrincipal ? (
            <div className="notice warning">
              <AlertTriangle size={18} />
              Approve {projected.principal} mock USDC before issuing this note.
            </div>
          ) : null}
          {canTransact && allowanceCoversPrincipal ? (
            <div className="notice success">
              <CheckCircle2 size={18} />
              Allowance covers this issue size.
            </div>
          ) : null}
          {error ? (
            <div className="notice danger">
              <AlertTriangle size={18} />
              {error.message}
            </div>
          ) : null}
          {txHash ? (
            <a
              className="notice success"
              href={`${productConfig.chain.explorerUrl}/tx/${txHash}`}
              target="_blank"
              rel="noreferrer"
            >
              <ShieldCheck size={18} />
              Transaction submitted: {shortHash(txHash)}
            </a>
          ) : null}

          <div className="action-stack">
            <button
              className="button secondary action-button"
              onClick={approveCollateral}
              disabled={!canApprove || isSigning}
            >
              <CheckCircle2 size={18} />
              {pendingAction === "approve"
                ? "Approving"
                : allowanceCoversPrincipal
                  ? "mUSDC approved"
                  : "Approve mUSDC"}
            </button>
            <button
              className="button issue-button"
              onClick={issueNote}
              disabled={!canIssue || isSigning}
            >
              <BadgeDollarSign size={18} />
              {pendingAction === "issue"
                ? "Issuing notes"
                : "Issue fixed and floating notes"}
              <ArrowRight size={18} />
            </button>
          </div>
        </div>

        <div className="panel portfolio">
          <div className="section-title">
            <Wallet size={18} />
            <h2>Portfolio</h2>
          </div>

          {!account.address ? (
            <div className="empty-state">
              <Wallet size={22} />
              <strong>No wallet connected</strong>
              <span>Connect to view note balances and maturity actions.</span>
            </div>
          ) : !hasDeployment ? (
            <div className="empty-state">
              <Clock3 size={22} />
              <strong>Awaiting testnet deployment</strong>
              <span>Balances will load after contract addresses are recorded.</span>
            </div>
          ) : (
            <div className="holding-list" aria-live="polite">
              {portfolioRows.map(([label, symbol, claim, state]) => (
                <div className="holding-row" key={symbol}>
                  <div>
                    <span>{label}</span>
                    <strong>{symbol}</strong>
                    <small>{claim}</small>
                  </div>
                  <div className="holding-state">{state}</div>
                </div>
              ))}
            </div>
          )}

          <div className="redeem-grid">
            <button
              className="button ghost action-button"
              onClick={redeemFixed}
              disabled={!canRedeem || isSigning}
            >
              <RefreshCcw size={17} />
              {pendingAction === "redeemFixed" ? "Redeeming" : "Redeem fixed"}
            </button>
            <button
              className="button ghost action-button"
              onClick={redeemFloating}
              disabled={!canRedeem || isSigning}
            >
              <RefreshCcw size={17} />
              {pendingAction === "redeemFloating"
                ? "Redeeming"
                : "Redeem floating"}
            </button>
          </div>
        </div>

        <div className="panel risk-modes">
          <div className="section-title">
            <ShieldCheck size={18} />
            <h2>Fixed / Floating Risk</h2>
          </div>
          <div className="segmented compact" aria-label="Risk mode">
            <button
              className={riskMode === "fixed" ? "active" : ""}
              onClick={() => setRiskMode("fixed")}
            >
              Fixed
            </button>
            <button
              className={riskMode === "floating" ? "active" : ""}
              onClick={() => setRiskMode("floating")}
            >
              Floating
            </button>
          </div>
          <div className={`risk-card ${riskMode}`}>
            <strong>
              {riskMode === "fixed"
                ? "Senior coupon has reserve priority."
                : "Residual token absorbs funding variability."}
            </strong>
            <span>
              {riskMode === "fixed"
                ? "Fixed redemption is blocked unless the funding pool covers coupon plus reserve floor at maturity."
                : "Floating redemption is unavailable until all fixed notes are redeemed, and payout can be zero after negative funding."}
            </span>
          </div>
        </div>

        <div className="panel ladder">
          <div className="section-title">
            <LineChart size={18} />
            <h2>Funding Curve</h2>
          </div>
          <div className="maturity-table">
            <div className="row header">
              <span>Maturity</span>
              <span>Coupon</span>
              <span>Fixed bid</span>
              <span>Float ask</span>
            </div>
            {maturities.map((item) => (
              <div className="row" key={item.label}>
                <strong>{item.label}</strong>
                <span>{item.coupon}</span>
                <span>{item.fixedBid}</span>
                <span>{item.floatAsk}</span>
              </div>
            ))}
          </div>
          <div className="curve-bars" aria-label="Funding curve chart">
            {maturities.map((item, index) => (
              <div key={item.label} style={{ height: `${42 + index * 18}px` }}>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="panel deployment-stack">
          <div className="section-title">
            <Activity size={18} />
            <h2>Live Stack</h2>
          </div>
          <div className="deployment-list">
            {deploymentRows.map(([label, address]) => (
              <div className="deployment-row" key={label}>
                <span>{label}</span>
                <strong>{address ? shortAddress(address) : "Pending"}</strong>
              </div>
            ))}
            <div className="deployment-row">
              <span>Default series</span>
              <strong>
                {defaultSeriesId === null ? "Pending" : `#${defaultSeriesId}`}
              </strong>
            </div>
          </div>
        </div>

        <div className="panel risks">
          <div className="section-title">
            <ShieldCheck size={18} />
            <h2>Risk Facts</h2>
          </div>
          <div className="risk-list">
            {riskRows.map(([label, value, note]) => (
              <div className="risk-row" key={label}>
                <div>
                  <span>{label}</span>
                  <small>{note}</small>
                </div>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

function Metric({
  label,
  value,
  tone
}: {
  label: string;
  value: string;
  tone?: "gold" | "green" | "blue";
}) {
  return (
    <div className={`metric ${tone ?? ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function shortAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function shortHash(hash: string) {
  return `${hash.slice(0, 10)}...${hash.slice(-6)}`;
}

function parsePrincipalUnits(value: string) {
  try {
    return parseUnits(value && Number(value) > 0 ? value : "0", 6);
  } catch {
    return 0n;
  }
}
