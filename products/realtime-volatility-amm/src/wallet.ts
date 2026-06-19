export interface SolanaWalletProvider {
  isPhantom?: boolean;
  publicKey?: { toBase58(): string };
  connect(): Promise<{ publicKey: { toBase58(): string } }>;
  disconnect(): Promise<void>;
}

declare global {
  interface Window {
    solana?: SolanaWalletProvider;
  }
}

export function getBrowserWallet(): SolanaWalletProvider | null {
  if (typeof window === "undefined") return null;
  return window.solana ?? null;
}
