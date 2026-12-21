"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Home" },
  { href: "/news", label: "News" },
  { href: "/week", label: "This week" },
  { href: "/what-if", label: "What if" },
  { href: "/holdings", label: "Holdings" },
] as const;

/** The five screens. The current one is marked with a thread across its top. */
export function Tabs() {
  const path = usePathname();
  return (
    <nav aria-label="Screens" className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {TABS.map(({ href, label }) => {
          const current = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={`relative flex min-h-14 items-center justify-center px-1 text-center text-sm leading-tight font-semibold ${current ? "text-cloth" : "text-muted hover:text-ink"}`}
              >
                {current && <span aria-hidden className="absolute inset-x-3 top-0 h-1 rounded-b bg-cloth" />}
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
