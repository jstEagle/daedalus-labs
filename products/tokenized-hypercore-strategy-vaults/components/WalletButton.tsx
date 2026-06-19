"use client";

import { CheckCircle2, LogOut, PlugZap, Wallet } from "lucide-react";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";

import { deploymentConfig } from "@/config/chains";

function shortAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function WalletButton() {
  const { address, chainId, isConnected } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const isTargetChain = chainId === deploymentConfig.expectedChainId;

  if (!isConnected || !address) {
    return (
      <button
        className="primary-button"
        disabled={isPending || connectors.length === 0}
        onClick={() => connect({ connector: connectors[0] })}
        type="button"
      >
        <Wallet size={18} />
        {isPending ? "Connecting" : "Connect wallet"}
      </button>
    );
  }

  return (
    <>
      <span className={isTargetChain ? "network-pill status-open" : "network-pill status-paused"}>
        <CheckCircle2 size={16} />
        {shortAddress(address)}
      </span>
      {!isTargetChain ? (
        <button
          className="primary-button"
          disabled={isSwitching}
          onClick={() => switchChain({ chainId: deploymentConfig.expectedChainId })}
          type="button"
        >
          <PlugZap size={18} />
          {isSwitching ? "Switching" : "Switch to HyperEVM"}
        </button>
      ) : null}
      <button
        aria-label="Disconnect wallet"
        className="icon-button"
        onClick={() => disconnect()}
        title="Disconnect wallet"
        type="button"
      >
        <LogOut size={18} />
      </button>
    </>
  );
}
