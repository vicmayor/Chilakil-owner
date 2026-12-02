"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { BarChart3, Ellipsis, Home, Users } from "lucide-react";
import { hrefWithoutRefreshParam } from "@/lib/refresh-app";
import { dict, type Lang } from "@/lib/i18n";

const PRIMARY = ["/dashboard", "/sales", "/employees"] as const;

/** Floating pill bar. Active tab: black with yellow text. Sits 22px + safe area from the bottom. */
export function BottomNav({ inboxCount = 0, lang = "es" }: { inboxCount?: number; lang?: Lang }) {
  const pathname = usePathname();
  const t = dict(lang).nav;

  useEffect(() => {
    const next = hrefWithoutRefreshParam(window.location.href);
    if (!next) return;
    window.history.replaceState(window.history.state, "", next);
  }, []);

  const tabs = [
    { href: "/dashboard", label: t.home, icon: Home },
    { href: "/sales", label: t.sales, icon: BarChart3 },
    { href: "/employees", label: t.team, icon: Users },
    { href: "/more", label: t.more, icon: Ellipsis },
  ];

  const isActive = (href: string) =>
    href === "/more"
      ? !PRIMARY.some((h) => pathname === h || pathname.startsWith(`${h}/`))
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30"
        style={{
          height: "calc(116px + env(safe-area-inset-bottom))",
          background: "linear-gradient(rgba(242,242,242,0), #F2F2F2 55%)",
        }}
      />
      <nav
        aria-label={t.sections}
        className="fixed inset-x-0 z-40 flex justify-center px-4"
        style={{ bottom: "calc(22px + env(safe-area-inset-bottom))" }}
      >
        <ul className="c2-nav-in flex gap-1 rounded-full bg-card p-1.5 shadow-[0_8px_24px_-10px_rgba(0,0,0,0.35)]">
          {tabs.map((tab) => {
            const active = isActive(tab.href);
            const Icon = tab.icon;
            const badge = tab.href === "/more" && inboxCount > 0 && !active;
            return (
              <li key={tab.href}>
                <Link
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "c2-tap flex min-h-12 items-center gap-2 rounded-full bg-ink px-[18px] text-sm font-semibold text-chile"
                      : "c2-tap relative flex min-h-12 min-w-[60px] flex-col items-center justify-center gap-px rounded-full px-2 text-[11px] font-medium text-muted"
                  }
                >
                  <Icon size={20} strokeWidth={active ? 2 : 1.8} aria-hidden />
                  {tab.label}
                  {badge ? (
                    <span className="absolute right-3 top-1.5 h-2 w-2 rounded-full bg-chile ring-2 ring-card" aria-hidden />
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
