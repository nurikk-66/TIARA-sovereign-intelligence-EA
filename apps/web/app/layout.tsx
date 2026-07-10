import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SovereignRAG | TiARA Enterprise",
  description: "Confidential document intelligence, fully self-hosted on AMD ROCm infrastructure.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-background text-on-surface antialiased">{children}</body>
    </html>
  );
}
