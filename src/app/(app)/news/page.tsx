import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { loadTracker } from "@/lib/load";
import { newsStatus } from "@/lib/status";
import type { Alert, Item } from "@/lib/types";
import { markAllRead } from "../../actions";
import { AlertItem } from "../../alert-list";
import { PushToggle } from "../../push-toggle";
import { DISCLAIMER, link } from "../../ui";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "yours", label: "Yours" },
  { key: "central_bank", label: "Central bank" },
  { key: "oil", label: "Oil" },
  { key: "abroad", label: "Abroad" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

/** "Yours" is a story that reaches something you hold; the rest are the story's category. */
function keep(filter: Filter, a: Alert, held: Set<string>): boolean {
  if (filter === "all") return true;
  if (filter === "yours") return a.effects.some((e) => held.has(e.item_id));
  return a.category === filter;
}

export default function News({ searchParams }: PageProps<"/news">) {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <NewsScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function NewsScreen({ searchParams }: Pick<PageProps<"/news">, "searchParams">) {
  const supabase = await requireUser();
  const [{ items, alerts, state }, { f }] = await Promise.all([loadTracker(supabase), searchParams]);
  const filter: Filter = FILTERS.some((x) => x.key === f) ? (f as Filter) : "all";
  const byId = new Map<string, Item>(items.map((i) => [i.id, i]));
  const held = new Set(items.filter((i) => i.quantity).map((i) => i.id));
  // New high-impact stories lead; the rest stay newest first.
  const urgent = (a: Alert) => Number(a.level === "high" && !a.read_at);
  const shown = alerts.filter((a) => keep(filter, a, held)).sort((a, b) => urgent(b) - urgent(a));

  return (
    <main className="mx-auto max-w-xl px-5 pt-[max(env(safe-area-inset-top),1.5rem)] pb-8">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-3xl">News</h1>
        {alerts.some((a) => !a.read_at) && (
          <form action={markAllRead}>
            <button className={`${link} rounded-lg px-1 py-2 whitespace-nowrap hover:bg-wash`}>Mark all as read</button>
          </form>
        )}
      </div>
      <p className="mt-1 text-muted">Only news that can move prices. Gossip and sponsorships are left out. {newsStatus(state).text}</p>
      <nav aria-label="Filter the news" className="mt-4 -mx-5 overflow-x-auto px-5">
        <ul className="flex gap-2">
          {FILTERS.map((x) => (
            <li key={x.key}>
              <Link
                href={x.key === "all" ? "/news" : `/news?f=${x.key}`}
                scroll={false}
                aria-current={filter === x.key ? "page" : undefined}
                className={`block rounded-full px-3.5 py-2 font-semibold whitespace-nowrap ${filter === x.key ? "bg-cloth text-white" : "bg-wash text-ink hover:bg-rule"}`}
              >
                {x.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {shown.length > 0 ? (
        <ul className="mt-2 divide-y divide-rule">
          {shown.map((a) => (
            <AlertItem key={a.id} alert={a} items={byId} />
          ))}
        </ul>
      ) : (
        <p className="mt-5 max-w-[60ch] text-muted">
          {!items.length
            ? "Stories appear here once you add something you hold."
            : filter === "all"
              ? "No stories yet. Most news doesn't touch what you hold, so quiet days are normal."
              : "No stories under this filter yet."}
        </p>
      )}
      <footer className="mt-8 flex flex-col gap-5 border-t border-rule pt-6">
        <PushToggle />
        <p className="max-w-[68ch] text-sm text-muted">{DISCLAIMER}</p>
      </footer>
    </main>
  );
}
