"use client";

import { useEffect, useMemo, useState } from "react";
import { createPublicClient, custom, formatEther, type Address } from "viem";
import { hyperEvmTestnet } from "../config/chains";
import { buildHip3UnsignedPayload } from "../config/hip3-payload";
import { hyperliquidConfig } from "../config/hyperliquid";
import type { defaultLaunchProfile } from "../config/launch-profile";

type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] | object }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
};

type WalletState =
  | { status: "idle"; address?: undefined; balance?: undefined; message: string }
  | { status: "connecting"; address?: undefined; balance?: undefined; message: string }
  | { status: "connected"; address: Address; balance: string; message: string }
  | { status: "wrong-chain"; address?: Address; balance?: undefined; message: string }
  | { status: "error"; address?: undefined; balance?: undefined; message: string };

type ProposalState =
  | { status: "idle"; message: string }
  | { status: "blocked"; message: string }
  | { status: "ready"; message: string }
  | { status: "copied"; message: string };

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
  }
}

const chainHexId = `0x${hyperEvmTestnet.id.toString(16)}`;

function shortAddress(address: Address) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function formatUsd(value: number) {
  return `$${value.toLocaleString()}`;
}

export function LaunchConsole({ profile }: { profile: typeof defaultLaunchProfile }) {
  const [wallet, setWallet] = useState<WalletState>({
    status: "idle",
    message: "Connect an EVM wallet to verify HyperEVM testnet access."
  });
  const [completedChecks, setCompletedChecks] = useState<Set<string>>(
    () => new Set(profile.checks.slice(0, 2))
  );
  const [proposal, setProposal] = useState<ProposalState>({
    status: "idle",
    message: "Complete every readiness gate before preparing the unsigned operator payload."
  });

  const totalOiCap = useMemo(
    () => profile.markets.reduce((sum, market) => sum + market.notionalOiCap, 0),
    [profile.markets]
  );

  const launchReadiness = completedChecks.size / profile.checks.length;
  const allChecksComplete = completedChecks.size === profile.checks.length;
  const walletReady = wallet.status === "connected";
  const canPrepareProposal = walletReady && allChecksComplete;

  const hip3Payload = useMemo(() => buildHip3UnsignedPayload(profile), [profile]);

  useEffect(() => {
    if (!window.ethereum?.on) return;

    const handleAccountsChanged = (accounts: unknown) => {
      const nextAccounts = accounts as Address[];
      if (!nextAccounts.length) {
        setWallet({
          status: "idle",
          message: "Wallet disconnected. Reconnect before preparing a proposal."
        });
      }
    };

    const handleChainChanged = (chainId: unknown) => {
      if (chainId !== chainHexId) {
        setWallet({
          status: "wrong-chain",
          message: `Wallet changed away from ${hyperEvmTestnet.name}. Switch back to continue.`
        });
      }
    };

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);

    return () => {
      window.ethereum?.removeListener?.("accountsChanged", handleAccountsChanged);
      window.ethereum?.removeListener?.("chainChanged", handleChainChanged);
    };
  }, []);

  async function ensureHyperEvmChain(provider: Eip1193Provider) {
    try {
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: chainHexId }]
      });
    } catch (error) {
      const code = typeof error === "object" && error && "code" in error ? error.code : undefined;
      if (code !== 4902) throw error;

      await provider.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: chainHexId,
            chainName: hyperEvmTestnet.name,
            nativeCurrency: hyperEvmTestnet.nativeCurrency,
            rpcUrls: hyperEvmTestnet.rpcUrls.default.http,
            blockExplorerUrls: [hyperEvmTestnet.blockExplorers?.default.url]
          }
        ]
      });
    }
  }

  async function connectWallet() {
    try {
      if (!window.ethereum) {
        setWallet({
          status: "error",
          message: "No injected EVM wallet found. Install or unlock a wallet that supports custom EVM chains."
        });
        return;
      }

      setWallet({
        status: "connecting",
        message: `Requesting wallet access and switching to ${hyperEvmTestnet.name}.`
      });

      await ensureHyperEvmChain(window.ethereum);

      const chainId = await window.ethereum.request({ method: "eth_chainId" });
      if (chainId !== chainHexId) {
        setWallet({
          status: "wrong-chain",
          message: `Wallet is on ${String(chainId)}. Expected ${chainHexId} for ${hyperEvmTestnet.name}.`
        });
        return;
      }

      const accounts = (await window.ethereum.request({
        method: "eth_requestAccounts"
      })) as Address[];

      const address = accounts[0];
      if (!address) {
        setWallet({ status: "error", message: "Wallet returned no account." });
        return;
      }

      const client = createPublicClient({
        chain: hyperEvmTestnet,
        transport: custom(window.ethereum)
      });
      const balance = await client.getBalance({ address });
      setWallet({
        status: "connected",
        address,
        balance: `${Number(formatEther(balance)).toFixed(4)} HYPE`,
        message: "Wallet connected on HyperEVM testnet."
      });
    } catch (error) {
      setWallet({
        status: "error",
        message: error instanceof Error ? error.message : "Wallet connection failed."
      });
    }
  }

  function toggleCheck(check: string) {
    setProposal({
      status: "idle",
      message: "Readiness changed. Prepare the unsigned payload again after review."
    });
    setCompletedChecks((current) => {
      const next = new Set(current);
      if (next.has(check)) {
        next.delete(check);
      } else {
        next.add(check);
      }
      return next;
    });
  }

  function prepareProposal() {
    if (!walletReady) {
      setProposal({
        status: "blocked",
        message: "Connect an EVM wallet on HyperEVM testnet before preparing the proposal."
      });
      return;
    }
    if (!allChecksComplete) {
      setProposal({
        status: "blocked",
        message: `${profile.checks.length - completedChecks.size} readiness gates remain incomplete.`
      });
      return;
    }

    setProposal({
      status: "ready",
      message: "Unsigned HIP-3 payload prepared. Review it before using deployer signing tooling."
    });
  }

  async function copyPayload() {
    await navigator.clipboard.writeText(JSON.stringify(hip3Payload, null, 2));
    setProposal({
      status: "copied",
      message: "Unsigned payload copied. This is not a deployment transaction."
    });
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            FP
          </span>
          <div>
            <div className="brand-title">ForgePerps</div>
            <div className="brand-subtitle">HIP-3 market launch factory</div>
          </div>
        </div>
        <div className="badge-row">
          <span className="badge live">HyperEVM testnet</span>
          <span className="badge review">Unsigned proposal</span>
          <span className="badge risk">CoreWriter gated</span>
        </div>
      </header>

      <main className="main">
        <section>
          <div className="hero">
            <div>
              <p className="meta">
                {profile.dexCode} / {profile.fullName}
              </p>
              <h1>Deploy a governed perp DEX with explicit risk gates.</h1>
              <p className="hero-copy">
                Configure the first HIP-3 markets, connect an EVM wallet on HyperEVM
                testnet, and prepare an unsigned operator payload for deployer review.
              </p>
              <div className="metrics">
                <div className="metric">
                  <strong>{profile.markets.length}</strong>
                  <span>seed markets</span>
                </div>
                <div className="metric">
                  <strong>{formatUsd(totalOiCap)}</strong>
                  <span>initial OI cap</span>
                </div>
                <div className="metric">
                  <strong>{Math.round(launchReadiness * 100)}%</strong>
                  <span>readiness</span>
                </div>
              </div>
            </div>
            <div className="forge-visual" aria-hidden="true" />
          </div>

          <div className="grid">
            <section className="panel">
              <div className="section-header">
                <h2>Launch Proposal</h2>
                <span className={canPrepareProposal ? "badge live" : "badge review"}>
                  {canPrepareProposal ? "ready" : "blocked"}
                </span>
              </div>
              <div className="form-grid">
                <label>
                  DEX code
                  <input readOnly value={profile.dexCode} />
                </label>
                <label>
                  Collateral token index
                  <input readOnly value={profile.collateralTokenIndex} />
                </label>
                <label>
                  Oracle updater
                  <input readOnly value={profile.oracleUpdaterRole} />
                </label>
                <label>
                  Fee recipient
                  <input readOnly value={profile.feeRecipientRole} />
                </label>
              </div>
              <div className="diff-grid">
                <div>
                  <span>Maker depth target</span>
                  <strong>{formatUsd(profile.makerProgram.targetDepthUsd)}</strong>
                </div>
                <div>
                  <span>Max spread</span>
                  <strong>{profile.makerProgram.maxSpreadBps} bps</strong>
                </div>
                <div>
                  <span>Initial rebate</span>
                  <strong>{profile.makerProgram.initialRebateBps} bps</strong>
                </div>
              </div>
              <div className="status-callout" data-state={proposal.status}>
                {proposal.message}
              </div>
              <div className="wallet-actions two-column">
                <button className="primary-button" disabled={!canPrepareProposal} onClick={prepareProposal}>
                  Prepare unsigned payload
                </button>
                <button
                  className="secondary-button"
                  disabled={proposal.status !== "ready" && proposal.status !== "copied"}
                  onClick={copyPayload}
                >
                  Copy payload
                </button>
              </div>
            </section>

            <section className="panel">
              <div className="section-header">
                <h2>Seed Markets</h2>
                <span className="meta">strict isolated margin</span>
              </div>
              {profile.markets.length === 0 ? (
                <div className="empty-state">No seed markets configured.</div>
              ) : (
                <div className="market-list">
                  {profile.markets.map((market) => (
                    <article className="market-card" key={market.coin}>
                      <div className="market-title">
                        <div>
                          <div className="market-code">{market.coin}</div>
                          <h3>{market.displayName}</h3>
                        </div>
                        <span className="badge live">{market.category}</span>
                      </div>
                      <p className="market-description">{market.description}</p>
                      <div className="market-stats">
                        <div className="stat">
                          <span>Oracle px</span>
                          <strong>{market.oraclePx}</strong>
                        </div>
                        <div className="stat">
                          <span>OI cap</span>
                          <strong>{formatUsd(market.notionalOiCap)}</strong>
                        </div>
                        <div className="stat">
                          <span>Size decimals</span>
                          <strong>{market.szDecimals}</strong>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </section>

        <aside className="grid">
          <section className="wallet-panel">
            <div className="section-header">
              <h2>Wallet</h2>
              <span className={walletReady ? "badge live" : wallet.status === "error" ? "badge risk" : "badge review"}>
                {wallet.status}
              </span>
            </div>
            <p className="meta">
              Chain {hyperEvmTestnet.id}, official RPC {hyperliquidConfig.hyperevm.testnetRpcUrl}
            </p>
            <div className="wallet-actions">
              <button className="primary-button" disabled={wallet.status === "connecting"} onClick={connectWallet}>
                {wallet.status === "connecting" ? "Connecting..." : "Connect EVM wallet"}
              </button>
              <button
                className="secondary-button"
                onClick={() =>
                  setWallet({
                    status: "idle",
                    message: "Connect an EVM wallet to verify HyperEVM testnet access."
                  })
                }
              >
                Reset
              </button>
            </div>
            <div className="status-callout" data-state={wallet.status}>
              {wallet.message}
            </div>
            {wallet.status === "connected" ? (
              <div className="address">
                {shortAddress(wallet.address)}
                <br />
                {wallet.balance}
              </div>
            ) : null}
          </section>

          <section className="panel">
            <div className="section-header">
              <h2>Launch Checklist</h2>
              <span className={allChecksComplete ? "badge live" : "badge review"}>
                {completedChecks.size}/{profile.checks.length}
              </span>
            </div>
            <div className="checklist">
              {profile.checks.map((check) => (
                <label className="check" key={check}>
                  <input
                    checked={completedChecks.has(check)}
                    onChange={() => toggleCheck(check)}
                    type="checkbox"
                  />
                  <span>{check}</span>
                </label>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="section-header">
              <h2>HIP-3 Payload</h2>
              <span className="meta">unsigned</span>
            </div>
            <pre className="payload">{JSON.stringify(hip3Payload, null, 2)}</pre>
          </section>
        </aside>
      </main>
    </div>
  );
}
