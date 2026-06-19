import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ForgePerps",
  description: "HIP-3 perp DEX launch factory for HyperEVM builders."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
