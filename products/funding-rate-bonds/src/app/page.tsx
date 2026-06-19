"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, createConfig, injected, WagmiProvider } from "wagmi";
import { hyperevmTestnet } from "@/config/hyperevm";
import { Dashboard } from "@/components/dashboard";

const wagmiConfig = createConfig({
  chains: [hyperevmTestnet],
  connectors: [injected()],
  transports: {
    [hyperevmTestnet.id]: http(hyperevmTestnet.rpcUrls.default.http[0])
  },
  ssr: true
});

const queryClient = new QueryClient();

export default function Home() {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <Dashboard />
      </QueryClientProvider>
    </WagmiProvider>
  );
}
