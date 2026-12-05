"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { dict, type Lang } from "@/lib/i18n";

const LINKS = [
  { href: "/dashboard", key: "home" },
  { href: "/sales", key: "sales" },
  { href: "/employees", key: "team" },
  { href: "/accounting", key: "books" },
  { href: "/more", key: "more" },
] as const;

/** Horizontal menu for wide screens. Hidden on the phone. */
export function DesktopNav({ lang }: { lang: Lang }) {
  const pathname = usePathname();
  const t = dict(lang);
  return (
    <nav aria-label={t.nav.sections} className="sticky top-0 z-20 hidden border-b border-line bg-paper/95 px-8 py-3 backdrop-blur md:block">
      <div className="mx-auto flex w-full max-w-5xl items-center gap-2">
        {LINKS.map((link) => {
          const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
          const label = link.key === "books" ? t.more.books : t.nav[link.key];
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`c2-tap inline-flex items-center rounded-full px-4 text-sm font-semibold ${
                active ? "bg-ink text-chile" : "text-ink"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
