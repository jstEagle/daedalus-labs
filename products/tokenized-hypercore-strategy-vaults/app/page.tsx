"use client";

import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpRight,
  BadgeDollarSign,
  Ban,
  CheckCircle2,
  CircleDollarSign,
  Gauge,
  LockKeyhole,
  PauseCircle,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp
} from "lucide-react";
import { useMemo, useState } from "react";
import { encodeAbiParameters, keccak256, parseUnits } from "viem";
import { useAccount, useWriteContract } from "wagmi";

import { WalletButton } from "@/components/WalletButton";
import { contractAddresses, marketIds, mockUsdcAbi, vaultAbi } from "@/config/contracts";
import { deploymentConfig } from "@/config/chains";
import { selectedVaultId, strategyVaults, VaultStatus } from "@/config/vaults";

function StatusPill({ status }: { status: VaultStatus }) {
  const label = status === "open" ? "Open" : status === "guarded" ? "Guarded" : "Paused";
  return <span className={`status-pill status-${status}`}>{label}</span>;
}

function ReadinessIcon({ ready }: { ready: boolean }) {
  return ready ? <CheckCircle2 color="var(--success)" size={18} /> : <AlertTriangle color="var(--warning)" size={18} />;
}

type FlowStatus = "idle" | "success" | "error";
type FlowKind = "approve" | "deposit" | "withdraw" | "manager" | "corewriter" | "guardian";

const flowCopy: Record<FlowKind, { success: string; error: string }> = {
  approve: {
    success: "Approval submitted to the connected wallet.",
    error: "Approval requires a connected wallet, HyperEVM testnet, and deployed asset/vault addresses."
  },
  deposit: {
    success: "Deposit submitted to the connected wallet.",
    error: "Deposit requires approval, a connected wallet, HyperEVM testnet, and a deployed vault."
  },
  withdraw: {
    success: "Withdrawal submitted to the connected wallet.",
    error: "Withdrawal requires a connected wallet on HyperEVM testnet and a deployed vault."
  },
  manager: {
    success: "Manager action queue transaction submitted to the connected wallet.",
    error: "Manager actions remain blocked until deployment and constraint checks are live."
  },
  corewriter: {
    success: "CoreWriter submission transaction submitted to the connected wallet.",
    error: "CoreWriter submission requires a queued action id and deployed vault."
  },
  guardian: {
    success: "Guardian control transaction submitted to the connected wallet.",
    error: "Guardian controls require a deployed vault contract."
  }
};

export default function Home() {
  const [depositAmount, setDepositAmount] = useState("25000");
  const [withdrawAmount, setWithdrawAmount] = useState("5000");
  const [queuedActionId, setQueuedActionId] = useState("");
  const [flowStatus, setFlowStatus] = useState<FlowStatus>("idle");
  const [flowKind, setFlowKind] = useState<FlowKind>("deposit");
  const { address, chainId, isConnected } = useAccount();
  const { data: txHash, error: writeError, isPending: writePending, writeContract } = useWriteContract();
  const selectedVault = useMemo(
    () => strategyVaults.find((vault) => vault.id === selectedVaultId) ?? strategyVaults[0],
    []
  );
  const onTargetChain = chainId === deploymentConfig.expectedChainId;
  const contracts = contractAddresses.hyperevmTestnet;
  const deployed = Boolean(contracts.vault && contracts.asset && contracts.hyperCoreAdapter);
  const depositAssets = parseDisplayUnits(depositAmount);
  const withdrawAssets = parseDisplayUnits(withdrawAmount);
  const sampleCoreWriterAction = useMemo(
    () =>
      encodeAbiParameters(
        [{ type: "string" }, { type: "bytes32" }, { type: "uint256" }],
        ["place-limit-order", marketIds.hypePerp, 75_000n * 1_000_000n]
      ),
    []
  );
  const sampleActionHash = keccak256(sampleCoreWriterAction);
  const queuedActionReady = /^0x[0-9a-fA-F]{64}$/.test(queuedActionId);
  const canSign = isConnected && onTargetChain && deployed && selectedVault.status === "open" && !writePending;
  const canApprove = canSign && Boolean(contracts.asset && contracts.vault) && depositAssets > 0n;
  const canDeposit = canSign && Boolean(contracts.vault) && depositAssets > 0n;
  const canWithdraw = canSign && Boolean(contracts.vault) && withdrawAssets > 0n;
  const canQueueManager = canSign && Boolean(contracts.vault);
  const canSubmitCoreWriter = canQueueManager && queuedActionReady;
  const canUseGuardian = isConnected && onTargetChain && deployed && !writePending;
  const estimatedDepositShares = Number.parseFloat(depositAmount || "0") / 1.0214;
  const estimatedWithdrawShares = Number.parseFloat(withdrawAmount || "0") / 1.0214;
  const readinessBlocker = !isConnected
    ? "Connect an EVM wallet before signing."
    : !onTargetChain
      ? "Switch to HyperEVM testnet."
      : !deployed
        ? "Deploy asset, adapter, and vault addresses in config/contracts.ts."
        : selectedVault.status !== "open"
          ? "The selected vault is not open for allocator actions."
          : null;
  const explorerTxUrl = txHash ? `${deploymentConfig.explorerUrl.replace(/\/$/, "")}/tx/${txHash}` : null;
  const showFlowStatus = (kind: FlowKind, allowed: boolean, action?: () => void) => {
    setFlowKind(kind);
    if (!allowed || !action) {
      setFlowStatus("error");
      return;
    }
    action();
    setFlowStatus("success");
  };

  return (
    <main className="page">
      <header className="topbar">
        <div className="brand">
          <div aria-hidden="true" className="brand-mark">
            <span />
            <span />
            <span />
          </div>
          <div>
            <div className="brand-name">StrataCore</div>
            <div className="brand-subtitle">Tokenized HyperCore Strategy Vaults</div>
          </div>
        </div>
        <div className="top-actions">
          <span className="network-pill">
            <Activity size={16} />
            HyperEVM testnet · chain {deploymentConfig.expectedChainId}
          </span>
          <WalletButton />
        </div>
      </header>

      <section className="hero-band">
        <div>
          <h1>Allocator controls for HyperCore-native strategy vaults.</h1>
          <p>
            ERC-4626-style HyperEVM vault shares, explicit manager permissions, and a production path for reading
            HyperCore state before allowing strategy actions.
          </p>
        </div>
        <div className="hero-metrics">
          <div className="metric">
            <strong>$3.17M</strong>
            <span>Prototype assets shown</span>
          </div>
          <div className="metric">
            <strong>3</strong>
            <span>Strategy constraints sets</span>
          </div>
          <div className="metric">
            <strong>1.50x</strong>
            <span>Hard leverage ceiling</span>
          </div>
          <div className="metric">
            <strong>{deployed ? "Live" : "Pending"}</strong>
            <span>Testnet deployment</span>
          </div>
        </div>
      </section>

      <div className="shell">
        <section className="main-column">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2>Vault marketplace</h2>
                <div className="meta">Strategy cards expose exposure, limits, manager status, and latest action.</div>
              </div>
              <span className="guardrail">
                <ShieldCheck size={16} />
                Constraints enforced onchain
              </span>
            </div>
            <div className="vault-grid">
              {strategyVaults.map((vault) => (
                <article className="vault-card" key={vault.id}>
                  <div className="vault-card-header">
                    <div>
                      <h3>{vault.name}</h3>
                      <div className="vault-symbol">{vault.symbol}</div>
                    </div>
                    <StatusPill status={vault.status} />
                  </div>
                  <div className="fact-grid">
                    <div className="fact">
                      <span className="label">Assets</span>
                      <strong className="value">{vault.assets}</strong>
                    </div>
                    <div className="fact">
                      <span className="label">Share price</span>
                      <strong className="value">{vault.sharePrice}</strong>
                    </div>
                    <div className="fact">
                      <span className="label">Leverage</span>
                      <strong className="value">{vault.leverage}</strong>
                    </div>
                    <div className="fact">
                      <span className="label">Drawdown</span>
                      <strong className="value">{vault.drawdown}</strong>
                    </div>
                  </div>
                  <ul className="constraint-list" aria-label={`${vault.name} constraints`}>
                    {vault.constraints.map((constraint) => (
                      <li className="guardrail" key={constraint}>
                        {constraint}
                      </li>
                    ))}
                  </ul>
                  <div className="meta">{vault.lastAction}</div>
                </article>
              ))}
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2>HyperCore adapter path</h2>
                <div className="meta">Interfaces are contract-first; live CoreWriter encoding remains blocked on testnet funding.</div>
              </div>
              <a className="secondary-button" href={deploymentConfig.explorerUrl} rel="noreferrer" target="_blank">
                <ArrowUpRight size={18} />
                Explorer
              </a>
            </div>
            <div className="table">
              <div className="table-row table-head">
                <span>Surface</span>
                <span>Config</span>
                <span>Status</span>
                <span>Owner</span>
                <span>Replacement path</span>
              </div>
              <div className="table-row">
                <span>HyperEVM RPC</span>
                <span>{deploymentConfig.rpcUrl}</span>
                <span>Configured</span>
                <span>Product config</span>
                <span>Use managed RPC only if public endpoint is degraded</span>
              </div>
              <div className="table-row">
                <span>HyperCore reader</span>
                <span>IHyperCoreReader</span>
                <span>Interface</span>
                <span>Contracts</span>
                <span>Bind official precompile addresses after docs validation</span>
              </div>
              <div className="table-row">
                <span>CoreWriter</span>
                <span>IHyperCoreWriter</span>
                <span>Interface</span>
                <span>Contracts</span>
                <span>Replace mock adapter with official action encoder</span>
              </div>
            </div>
          </div>
        </section>

        <aside className="side-column">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2>Allocator flows</h2>
                <div className="meta">{selectedVault.name}</div>
              </div>
              <CircleDollarSign color="var(--accent)" size={24} />
            </div>
            <div className="deposit-box">
              <div className="field">
                <label htmlFor="deposit-amount">Amount</label>
                <div className="input-wrap">
                  <input
                    id="deposit-amount"
                    inputMode="decimal"
                    min="0"
                    onChange={(event) => setDepositAmount(event.target.value)}
                    type="number"
                    value={depositAmount}
                  />
                  <span>mock USDC</span>
                </div>
              </div>
              <div className="fact-grid">
                <div className="fact">
                  <span className="label">Deposit shares</span>
                  <strong className="value">
                    {Number.isFinite(estimatedDepositShares) ? estimatedDepositShares.toFixed(2) : "0.00"}
                  </strong>
                </div>
                <div className="fact">
                  <span className="label">Wallet</span>
                  <strong className="value">{address ? "Connected" : "Required"}</strong>
                </div>
              </div>
              <button
                className="primary-button"
                disabled={!canApprove}
                onClick={() =>
                  showFlowStatus("approve", canApprove, () =>
                    writeContract({
                      address: contracts.asset!,
                      abi: mockUsdcAbi,
                      functionName: "approve",
                      args: [contracts.vault!, depositAssets]
                    })
                  )
                }
                type="button"
              >
                <ArrowDownToLine size={18} />
                {deployed ? "Approve deposit" : "Deploy vault first"}
              </button>
              <button
                className="secondary-button full-width"
                disabled={!canDeposit}
                onClick={() =>
                  showFlowStatus("deposit", canDeposit, () =>
                    writeContract({
                      address: contracts.vault!,
                      abi: vaultAbi,
                      functionName: "deposit",
                      args: [depositAssets, address!]
                    })
                  )
                }
                type="button"
              >
                <BadgeDollarSign size={18} />
                Deposit
              </button>
              <div className="divider" />
              <div className="field">
                <label htmlFor="withdraw-amount">Withdraw amount</label>
                <div className="input-wrap">
                  <input
                    id="withdraw-amount"
                    inputMode="decimal"
                    min="0"
                    onChange={(event) => setWithdrawAmount(event.target.value)}
                    type="number"
                    value={withdrawAmount}
                  />
                  <span>mock USDC</span>
                </div>
              </div>
              <div className="fact">
                <span className="label">Shares to burn</span>
                <strong className="value">
                  {Number.isFinite(estimatedWithdrawShares) ? estimatedWithdrawShares.toFixed(2) : "0.00"}
                </strong>
              </div>
              <button
                className="secondary-button full-width"
                disabled={!canWithdraw}
                onClick={() =>
                  showFlowStatus("withdraw", canWithdraw, () =>
                    writeContract({
                      address: contracts.vault!,
                      abi: vaultAbi,
                      functionName: "withdraw",
                      args: [withdrawAssets, address!, address!]
                    })
                  )
                }
                type="button"
              >
                <ArrowUpRight size={18} />
                Withdraw
              </button>
              {readinessBlocker ? <div className="callout">{readinessBlocker}</div> : null}
              {explorerTxUrl ? (
                <a className="tx-link" href={explorerTxUrl} rel="noreferrer" target="_blank">
                  View submitted transaction
                </a>
              ) : null}
              {writeError ? <div className="callout error-callout">{writeError.message}</div> : null}
              {flowStatus !== "idle" ? (
                <div className={flowStatus === "success" ? "callout success-callout" : "callout error-callout"}>
                  {flowCopy[flowKind][flowStatus]}
                </div>
              ) : null}
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2>Manager console</h2>
                <div className="meta">Actions are disabled unless the vault is deployed and constraints pass.</div>
              </div>
              <SlidersHorizontal color="var(--primary)" size={24} />
            </div>
            <div className="manager-actions">
              <div className="action-row">
                <div>
                  <strong>Queue rebalance</strong>
                  <span>Allowed markets: {selectedVault.markets.join(", ")}</span>
                </div>
                <button
                  className="icon-button"
                  disabled={!canQueueManager}
                  onClick={() =>
                    showFlowStatus("manager", canQueueManager, () =>
                      writeContract({
                        address: contracts.vault!,
                        abi: vaultAbi,
                        functionName: "queueManagerAction",
                        args: [marketIds.hypePerp, 75_000n * 1_000_000n, 12_500n, sampleActionHash]
                      })
                    )
                  }
                  title="Queue rebalance"
                  type="button"
                >
                  <TrendingUp size={18} />
                </button>
              </div>
              <div className="action-row">
                <div>
                  <strong>Pause manager</strong>
                  <span>Guardian control remains available.</span>
                </div>
                <button
                  className="icon-button"
                  disabled={!canUseGuardian}
                  onClick={() =>
                    showFlowStatus("guardian", canUseGuardian, () =>
                      writeContract({
                        address: contracts.vault!,
                        abi: vaultAbi,
                        functionName: "setPause",
                        args: [true]
                      })
                    )
                  }
                  title="Pause manager"
                  type="button"
                >
                  <PauseCircle size={18} />
                </button>
              </div>
              <div className="action-row">
                <div>
                  <strong>Emergency close</strong>
                  <span>Stops deposits and manager actions; available-asset withdrawals remain open.</span>
                </div>
                <button
                  className="icon-button danger-action"
                  disabled={!canUseGuardian}
                  onClick={() =>
                    showFlowStatus("guardian", canUseGuardian, () =>
                      writeContract({
                        address: contracts.vault!,
                        abi: vaultAbi,
                        functionName: "emergencyClose"
                      })
                    )
                  }
                  title="Emergency close"
                  type="button"
                >
                  <Ban size={18} />
                </button>
              </div>
            </div>
            <div className="callout subtle-callout">
              CoreWriter submissions require a queued action whose payload hash already passed market, notional, and
              leverage checks.
            </div>
            <div className="corewriter-box">
              <div className="field">
                <label htmlFor="queued-action-id">Queued action id</label>
                <div className="input-wrap mono-input">
                  <input
                    id="queued-action-id"
                    onChange={(event) => setQueuedActionId(event.target.value)}
                    placeholder="0x..."
                    spellCheck={false}
                    value={queuedActionId}
                  />
                </div>
              </div>
              <div className="hash-preview">
                <span>Sample payload hash</span>
                <strong>{sampleActionHash}</strong>
              </div>
              <button
                className="secondary-button full-width"
                disabled={!canSubmitCoreWriter}
                onClick={() =>
                  showFlowStatus("corewriter", canSubmitCoreWriter, () =>
                    writeContract({
                      address: contracts.vault!,
                      abi: vaultAbi,
                      functionName: "submitQueuedCoreWriterAction",
                      args: [queuedActionId as `0x${string}`, sampleCoreWriterAction]
                    })
                  )
                }
                type="button"
              >
                <ArrowUpRight size={18} />
                Submit CoreWriter action
              </button>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2>Readiness</h2>
                <div className="meta">Launch blockers are mirrored in STATUS.md.</div>
              </div>
              <Gauge color="var(--secondary)" size={24} />
            </div>
            <ul className="risk-list">
              <li>
                <ReadinessIcon ready />
                <span>Foundry contracts and tests are included locally.</span>
              </li>
              <li>
                <ReadinessIcon ready />
                <span>HyperEVM testnet chain config is checked in.</span>
              </li>
              <li>
                <ReadinessIcon ready={deployed} />
                <span>Testnet vault addresses are pending.</span>
              </li>
              <li>
                <LockKeyhole color="var(--info)" size={18} />
                <span>Private deployer keys stay in environment variables only.</span>
              </li>
            </ul>
          </div>
        </aside>
      </div>

      <footer className="footer-band">
        <span>Vault shares are prototype contracts and are not mainnet-ready.</span>
        <span>
          Faucet:{" "}
          <a href={deploymentConfig.faucetUrl} rel="noreferrer" target="_blank">
            Hyperliquid testnet drip
          </a>
        </span>
      </footer>
    </main>
  );
}

function parseDisplayUnits(value: string) {
  try {
    return parseUnits(value || "0", deploymentConfig.mockUsdcDecimals);
  } catch {
    return 0n;
  }
}
