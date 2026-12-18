"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpenCheck,
  Database,
  Shield,
  SlidersHorizontal,
} from "lucide-react";

const NAV_ITEMS = [
  {
    href: "/",
    label: "Gateway Console",
    sub: "Intercept & graph",
    icon: Shield,
  },
  {
    href: "/disclosures",
    label: "Disclosure Ledger",
    sub: "Cross-agent history",
    icon: BookOpenCheck,
  },
  {
    href: "/policies",
    label: "Policy Rules",
    sub: "Inference definitions",
    icon: SlidersHorizontal,
  },
  {
    href: "/benchmark",
    label: "Stateless Benchmark",
    sub: "Comparative eval",
    icon: BarChart3,
  },
];

export function AppShell({
  children,
  headerRight,
  pageTitle,
  pageSubtitle,
}: {
  children: React.ReactNode;
  headerRight?: React.ReactNode;
  pageTitle: string;
  pageSubtitle: string;
}) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen bg-[#f4f5f7] text-[#111318]">
      {/* Crisp Left Navigation Rail */}
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-[#e2e4e9] bg-white lg:flex">
        <div>
          <div className="border-b border-[#e2e4e9] px-4 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded border border-[#111318] bg-[#111318] text-white">
                <Shield className="h-4 w-4" />
              </div>
              <div>
                <div className="text-[13px] font-semibold tracking-tight text-[#111318]">
                  FRAGMENT FIREWALL
                </div>
                <div className="font-mono text-[10px] tracking-wider text-[#7c828d]">
                  MOSAIC GATEWAY v1.0
                </div>
              </div>
            </div>
          </div>

          <nav className="p-2.5">
            <div className="px-2 pb-1.5 pt-1 font-mono text-[10px] font-medium uppercase tracking-wider text-[#7c828d]">
              Control Plane
            </div>
            <ul className="space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`group flex items-start gap-2.5 rounded px-2.5 py-2 transition-colors ${
                        active
                          ? "bg-[#111318] text-white"
                          : "text-[#383e4a] hover:bg-[#f4f5f7] hover:text-[#111318]"
                      }`}
                    >
                      <Icon
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          active ? "text-white" : "text-[#7c828d] group-hover:text-[#111318]"
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium leading-tight">
                          {item.label}
                        </div>
                        <div
                          className={`mt-0.5 text-[11px] leading-tight ${
                            active ? "text-[#b8bec9]" : "text-[#7c828d]"
                          }`}
                        >
                          {item.sub}
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        <div className="border-t border-[#e2e4e9] bg-[#f8f9fb] p-3.5">
          <div className="mb-2 font-mono text-[10px] font-medium uppercase tracking-wider text-[#7c828d]">
            Runtime Guarantees
          </div>
          <div className="space-y-1.5 font-mono text-[11px] text-[#525866]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Database className="h-3 w-3 text-[#166534]" />
                STATE STORE
              </span>
              <span className="text-[#166534]">POSTGRES</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Activity className="h-3 w-3 text-[#111318]" />
                AUTH LOCK
              </span>
              <span className="text-[#111318]">SERIALIZED</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Header + Mobile Nav */}
        <header className="border-b border-[#e2e4e9] bg-white px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-[16px] font-semibold tracking-tight text-[#111318]">
                {pageTitle}
              </h1>
              <p className="mt-0.5 text-[12px] text-[#525866]">{pageSubtitle}</p>
            </div>
            {headerRight && <div className="flex items-center gap-2">{headerRight}</div>}
          </div>

          {/* Mobile / Tablet Compact Nav */}
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#e2e4e9] pt-2.5 lg:hidden">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded px-2.5 py-1 text-[12px] font-medium ${
                    active
                      ? "bg-[#111318] text-white"
                      : "border border-[#e2e4e9] bg-[#f8f9fb] text-[#383e4a]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </header>

        <main className="flex-1 p-4 md:p-5">{children}</main>
      </div>
    </div>
  );
}
