import type { Metadata } from "next";

import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "StrataCore | Tokenized HyperCore Strategy Vaults",
  description:
    "Allocator dashboard for ERC-4626-style HyperEVM vaults with HyperCore guardrails."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
