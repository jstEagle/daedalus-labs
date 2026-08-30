import type { Metadata } from "next";
import { Inter, Spline_Sans_Mono } from "next/font/google";
import { WalletShell } from "@/components/WalletShell";
import { sentryNetConfig } from "@/lib/config";
import "./styles.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const spline = Spline_Sans_Mono({
  variable: "--font-spline",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SentryNet | Restaked Risk Oracle",
  description:
    "A Solana risk oracle launch candidate for liquidation, reserve, and market-risk policy feeds.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${spline.variable}`}>
      <body>
        <WalletShell endpoint={sentryNetConfig.cluster.rpcUrl}>
          {children}
        </WalletShell>
      </body>
    </html>
  );
}
