"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BookOpenText,
  ChartNoAxesColumn,
  CircleHelp,
  Database,
  Menu,
  PanelsTopLeft,
  SlidersHorizontal,
  Workflow,
} from "lucide-react";
import { Modal } from "./Modal";

const nav = [
  { href: "/", label: "Interactive demo", icon: Workflow },
  { href: "/console", label: "Gateway console", icon: PanelsTopLeft },
  { href: "/disclosures", label: "Disclosure ledger", icon: BookOpenText },
  { href: "/policies", label: "Policy rules", icon: SlidersHorizontal },
  { href: "/benchmark", label: "Benchmark", icon: ChartNoAxesColumn },
];
export function AppShell({
  children,
  storage,
}: {
  children: React.ReactNode;
  storage: "local" | "memory" | "postgres";
}) {
  const pathname = usePathname();
  const [overlay, setOverlay] = useState<"menu" | "help" | null>(null);
  const db = { local: "Local PGlite", memory: "In-memory PGlite", postgres: "PostgreSQL" }[storage];
  const links = nav.map(({ href, label, icon: Icon }) => (
    <Link
      key={href}
      href={href}
      onClick={() => setOverlay(null)}
      aria-current={pathname === href ? "page" : undefined}
    >
      <Icon />
      {label}
    </Link>
  ));
  return (
    <>
      <a href="#content" className="skip">
        Skip to content
      </a>
      <header className="mast">
        <div className="mast-inner">
          <Link href="/" className="brand">
            <Image src="/icon.svg" alt="" width={34} height={38} loading="eager" unoptimized />
            Fragment Firewall
          </Link>
          <nav className="desktop-nav" aria-label="Workspace">
            {links}
          </nav>
          <div className="runtime">
            <Database />
            {db}
          </div>
          <button
            className="icon-btn"
            aria-label="How it works"
            title="How it works"
            onClick={() => setOverlay("help")}
          >
            <CircleHelp />
          </button>
          <button
            className="icon-btn mobile-menu"
            aria-label="Open navigation"
            onClick={() => setOverlay("menu")}
          >
            <Menu />
          </button>
        </div>
      </header>
      <main id="content" className={pathname === "/" ? "demo-page" : "workspace"}>
        {children}
      </main>
      {overlay === "menu" && (
        <Modal title="Workspace" onClose={() => setOverlay(null)}>
          <nav className="menu-list" aria-label="Workspace">
            {links}
          </nav>
        </Modal>
      )}
      {overlay === "help" && (
        <Modal title="How Fragment Firewall works" onClose={() => setOverlay(null)}>
          <div className="stack help">
            <p>
              A recipient can piece together a secret from separate, ordinary updates. This is called the{" "}
              <strong>mosaic effect</strong>.
            </p>
            <p>
              The standalone filter checks one message at a time. Fragment Firewall checks new facts against
              what this recipient already knows and applies the enabled rules.
            </p>
            <p>
              The demo runs synthetic messages through the real gateway. Released facts enter recipient
              history. Rewrites are checked again before release. Blocked messages stay in the audit trail
              only.
            </p>
            <p>
              Channels are simulated. Nothing is sent through Slack, Jira, webhooks or email. Deterministic
              patterns can miss sensitive information. The console can optionally request OpenAI extraction if
              configured.
            </p>
            <p>
              <strong>{db}</strong> ·{" "}
              {storage === "memory"
                ? "This session ends when the server stops."
                : storage === "local"
                  ? "History is stored on this device."
                  : "History uses the configured database."}{" "}
              Use synthetic data only. Original messages remain in the ledger even after a rewrite.
            </p>
          </div>
        </Modal>
      )}
    </>
  );
}
export function PageTitle({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children && <div className="actions">{children}</div>}
    </div>
  );
}
