"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode, useState } from "react";
import { WagmiProvider, createConfig, http } from "wagmi";
import { injected } from "wagmi/connectors";

import { hyperevmTestnet } from "@/config/chains";

const wagmiConfig = createConfig({
  chains: [hyperevmTestnet],
  connectors: [
    injected({
      target: "metaMask"
    }),
    injected()
  ],
  transports: {
    [hyperevmTestnet.id]: http(hyperevmTestnet.rpcUrls.default.http[0])
  },
  ssr: true
});

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
