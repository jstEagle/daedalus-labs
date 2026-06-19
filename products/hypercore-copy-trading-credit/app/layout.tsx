import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "MeritLine",
  description: "HyperCore copy-trading credit lines with live covenants."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
