import type { Metadata } from "next";
import localFont from "next/font/local";
import { connection } from "next/server";
import { AppShell } from "@/components/AppShell";
import { storageMode } from "@/lib/db/postgres";
import "./globals.css";
const sans = localFont({
  src: "../../node_modules/next/dist/next-devtools/server/font/geist-latin.woff2",
  variable: "--sans",
  weight: "100 900",
});
const mono = localFont({
  src: "../../node_modules/next/dist/next-devtools/server/font/geist-mono-latin.woff2",
  variable: "--mono",
  weight: "100 900",
});
export const metadata: Metadata = {
  title: "Fragment Firewall — Stateful Protection Against Cumulative AI Data Leakage",
  description:
    "Trace the facts AI agents disclose and see how recipient history changes a security decision.",
};
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <AppShell storage={storageMode()}>{children}</AppShell>
      </body>
    </html>
  );
}
