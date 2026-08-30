import type { Metadata } from "next";
import { IBM_Plex_Sans, IBM_Plex_Serif } from "next/font/google";
import { WalletShell } from "@/components/wallet-shell";
import "./globals.css";

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
});

const plexSerif = IBM_Plex_Serif({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-plex-serif",
});

export const metadata: Metadata = {
  title: "VeilCredit | Confidential RWA Credit Vault",
  description: "Solana private-credit vault workspace with Token-2022 transfer policy and repayment waterfall controls.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${plexSans.variable} ${plexSerif.variable}`}>
      <body>
        <WalletShell>{children}</WalletShell>
      </body>
    </html>
  );
}
