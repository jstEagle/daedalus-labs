import { createWalletClient, custom, type Address, type WalletClient } from "viem";
import { hyperEvmTestnet } from "@/src/config/chains";

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
    };
  }
}

export type WalletState = {
  address: Address | null;
  chainId: number | null;
  client: WalletClient | null;
};

export async function connectInjectedWallet(): Promise<WalletState> {
  if (!window.ethereum) {
    throw new Error("No injected EVM wallet found.");
  }

  const [address] = (await window.ethereum.request({ method: "eth_requestAccounts" })) as Address[];
  const chainIdHex = (await window.ethereum.request({ method: "eth_chainId" })) as string;
  let chainId = Number.parseInt(chainIdHex, 16);

  if (chainId !== hyperEvmTestnet.id) {
    const targetChainId = `0x${hyperEvmTestnet.id.toString(16)}`;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: targetChainId }]
      });
    } catch {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: targetChainId,
            chainName: hyperEvmTestnet.name,
            nativeCurrency: hyperEvmTestnet.nativeCurrency,
            rpcUrls: hyperEvmTestnet.rpcUrls.default.http,
            blockExplorerUrls: [hyperEvmTestnet.blockExplorers.default.url]
          }
        ]
      });
    }
    const updatedChainIdHex = (await window.ethereum.request({ method: "eth_chainId" })) as string;
    chainId = Number.parseInt(updatedChainIdHex, 16);
    if (chainId !== hyperEvmTestnet.id) {
      throw new Error("Wallet did not switch to HyperEVM testnet.");
    }
  }

  return {
    address,
    chainId,
    client: createWalletClient({
      account: address,
      chain: hyperEvmTestnet,
      transport: custom(window.ethereum)
    })
  };
}
