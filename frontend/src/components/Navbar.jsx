"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", match: (path) => path === "/" },
  {
    href: "/projects",
    label: "Projects",
    match: (path) => path === "/projects" || path.startsWith("/projects/"),
  },
];

function NavLinks() {
  const pathname = usePathname() || "/";

  return (
    <nav className="flex items-center gap-1" aria-label="Main navigation">
      {NAV_ITEMS.map((item) => {
        const active = item.match(pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
              active
                ? "bg-slate-800/90 text-emerald-300 ring-1 ring-slate-700/80"
                : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-100"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function NavLinksFallback() {
  return (
    <nav className="flex items-center gap-1" aria-label="Main navigation">
      {NAV_ITEMS.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="rounded-lg px-3.5 py-1.5 text-sm font-medium text-slate-400"
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

function getApiBadgeLabel() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
  try {
    const parsed = new URL(apiUrl);
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
      return `API :${parsed.port || "5000"}`;
    }
    return "API Live";
  } catch {
    return "API Live";
  }
}

export default function Navbar() {
  const apiLabel = getApiBadgeLabel();
  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070b14]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link href="/" className="group flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 transition group-hover:border-emerald-400/50 group-hover:bg-emerald-500/15">
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-semibold tracking-tight text-slate-100">
                SentinelScan
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                AI Code Security
              </span>
            </div>
          </Link>

          <Suspense fallback={<NavLinksFallback />}>
            <NavLinks />
          </Suspense>
        </div>

        <div className="hidden items-center gap-2 rounded-full border border-slate-800 bg-slate-900/70 px-3 py-1 text-xs text-slate-400 sm:flex">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]" />
          <span className="font-mono">{apiLabel}</span>
        </div>
      </div>
    </header>
  );
}
