"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { clearAccessToken, getAccessToken } from "@/lib/auth";
import { decodeAccessToken } from "@/lib/jwt";

interface NavItem {
  href: string;
  icon: string;
  label: string;
  enabled: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/chat", icon: "dashboard", label: "Command Center", enabled: true },
  { href: "#", icon: "science", label: "Model Laboratory", enabled: false },
  { href: "/documents", icon: "database", label: "Data Nexus", enabled: true },
  { href: "/system", icon: "query_stats", label: "System Health", enabled: true },
  { href: "#", icon: "memory", label: "Neural Assets", enabled: false },
  { href: "/audit", icon: "shield", label: "Security Hub", enabled: true },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [email, setEmail] = useState<string>("");

  useEffect(() => {
    const token = getAccessToken();
    if (token) {
      const decoded = decodeAccessToken(token);
      if (decoded) setEmail(decoded.email);
    }
  }, []);

  function handleLogout() {
    clearAccessToken();
    router.push("/login");
  }

  return (
    <aside className="w-[280px] h-full fixed left-0 top-0 border-r border-outline-variant bg-surface flex flex-col py-lg px-md z-50">
      <div className="mb-xl px-sm flex flex-col gap-xs">
        <div className="flex items-center gap-sm">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
            <span className="material-symbols-outlined text-on-primary text-[18px]">token</span>
          </div>
          <span className="text-headline-sm font-headline-sm font-bold text-primary tracking-tight">
            TiARA
          </span>
          <span className="bg-primary/10 text-primary px-xs py-[2px] rounded text-[10px] font-bold uppercase tracking-widest border border-primary/20">
            Enterprise
          </span>
        </div>
        <p className="text-[10px] monospaced text-on-surface-variant/60 uppercase tracking-tighter">
          vLLM: Active
        </p>
      </div>

      <nav className="flex-1 flex flex-col gap-xs overflow-y-auto scrollbar-hide">
        {NAV_ITEMS.map((item) => {
          const isActive = item.enabled && pathname.startsWith(item.href);
          if (!item.enabled) {
            return (
              <span
                key={item.label}
                title="Roadmap — not in MVP scope"
                className="flex items-center gap-md text-on-surface-variant/30 px-md py-sm rounded-lg cursor-not-allowed select-none"
              >
                <span className="material-symbols-outlined">{item.icon}</span>
                <span className="font-label-md text-label-md">{item.label}</span>
              </span>
            );
          }
          return (
            <Link
              key={item.label}
              href={item.href}
              className={
                isActive
                  ? "flex items-center gap-md bg-secondary-container text-on-secondary-container rounded-lg px-md py-sm font-bold transition-all"
                  : "flex items-center gap-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high px-md py-sm rounded-lg transition-colors duration-200"
              }
            >
              <span
                className="material-symbols-outlined"
                style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
              >
                {item.icon}
              </span>
              <span className="font-label-md text-label-md">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto pt-lg border-t border-outline-variant/30 space-y-sm">
        <button
          disabled
          title="Custom model deployment — roadmap item"
          className="w-full py-sm bg-surface-container-highest text-on-surface-variant/40 font-bold text-label-md rounded-lg cursor-not-allowed flex items-center justify-center gap-sm"
        >
          <span className="material-symbols-outlined text-[18px]">rocket_launch</span>
          Deploy Model
        </button>
        <div className="flex items-center gap-md p-sm hover:bg-surface-container rounded-lg transition-colors">
          <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-primary to-secondary flex items-center justify-center text-on-primary font-bold text-sm shrink-0">
            {email ? email[0].toUpperCase() : "?"}
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-body-sm font-bold text-on-surface truncate">
              {email || "Not signed in"}
            </span>
            <button
              onClick={handleLogout}
              className="text-[10px] text-outline hover:text-primary font-mono text-left"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
