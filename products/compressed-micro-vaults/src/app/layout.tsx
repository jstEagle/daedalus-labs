import type { Metadata } from "next";
import { PocketWalletProvider } from "@/components/wallet-provider";
import "./styles.css";

export const metadata: Metadata = {
  title: "PocketVault",
  description: "Compressed micro-vaults for Solana goal savings."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <PocketWalletProvider>{children}</PocketWalletProvider>
      </body>
    </html>
  );
}
