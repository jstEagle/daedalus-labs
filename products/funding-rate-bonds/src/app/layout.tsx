import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CurveCarry Funding Notes",
  description: "Fixed and floating funding-rate note issuance on HyperEVM."
};

export default function RootLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
