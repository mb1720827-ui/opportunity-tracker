import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { money, naira, nairaShort, percent, sinceText } from "@/lib/format";
import { groupSlug } from "@/lib/holdings";
import { loadTracker } from "@/lib/load";
import type { Alert, Item } from "@/lib/types";
import { signOut } from "../../actions";
import { AddItem } from "../../add-item";
import { ItemPanel } from "../../item-panel";
import { link, tone } from "../../ui";

export default function Holdings({ searchParams }: PageProps<"/holdings">) {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <HoldingsScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function HoldingsScreen({ searchParams }: Pick<PageProps<"/holdings">, "searchParams">) {
  const supabase = await requireUser();
  const [{ items, alerts, groups, weekFrom }, { item: picked }] = await Promise.all([loadTracker(supabase), searchParams]);
  const selected = typeof picked === "string" ? items.find((i) => i.id === picked) : undefined;
  const grouped = new Set(groups.flatMap((g) => g.items.map((i) => i.id)));
  const waiting = items.filter((i) => i.quantity && i.market !== "topic" && !grouped.has(i.id));
  const following = items.filter((i) => !i.quantity);
  const total = groups.reduce((s, g) => s + g.value, 0);

  return (
    <main className="mx-auto max-w-xl px-5 pt-[max(env(safe-area-inset-top),1.5rem)] pb-8">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-3xl">My holdings</h1>
        <AddItem onWhite />
      </div>
      {groups.length > 0 && (
        <p className="mt-2">
          Total value <strong className="font-display text-2xl tabular-nums">{naira(total)}</strong>
        </p>
      )}
      {selected && (
        <div className="mt-5">
          <ItemPanel key={selected.id} item={selected} />
        </div>
      )}

      {groups.map((g) => (
        <section key={g.name} id={groupSlug(g.name)} aria-labelledby={`h-${groupSlug(g.name)}`} className="mt-7 scroll-mt-4">
          <div className="flex items-baseline justify-between gap-3 border-b-2 border-cloth pb-1.5">
            <h2 id={`h-${groupSlug(g.name)}`} className="text-xl">
              {g.name}
            </h2>
            <p className="text-right tabular-nums">
              <span className="font-semibold">{nairaShort(g.value)}</span>{" "}
              {g.week_pct !== null && (
                <span className={tone(g.week_pct)}>
                  {percent(g.week_pct)} <span className="text-sm text-muted">{sinceText(weekFrom)}</span>
                </span>
              )}
            </p>
          </div>
          <ul className="divide-y divide-rule">
            {g.items.map((i) => (
              <HoldingRow key={i.id} item={i} alerts={alerts} selected={i.id === selected?.id} />
            ))}
          </ul>
        </section>
      ))}

      {waiting.length > 0 && (
        <section aria-labelledby="h-waiting" className="mt-7">
          <h2 id="h-waiting" className="border-b-2 border-rule pb-1.5 text-xl">
            Waiting for a price
          </h2>
          <ul className="divide-y divide-rule">
            {waiting.map((i) => (
              <HoldingRow key={i.id} item={i} alerts={alerts} selected={i.id === selected?.id} />
            ))}
          </ul>
        </section>
      )}

      {following.length > 0 && (
        <section aria-labelledby="h-following" className="mt-7">
          <h2 id="h-following" className="border-b-2 border-rule pb-1.5 text-xl">
            Following
          </h2>
          <p className="mt-1 text-sm text-muted">News about these shows up, but they count in no total.</p>
          <ul className="divide-y divide-rule">
            {following.map((i) => (
              <HoldingRow key={i.id} item={i} alerts={alerts} selected={i.id === selected?.id} />
            ))}
          </ul>
        </section>
      )}

      {!items.length && <p className="mt-6 max-w-[60ch] text-muted">Nothing here yet. Add the shares and coins you hold, and the topics you want news about.</p>}

      <form action={signOut} className="mt-10 border-t border-rule pt-6">
        <button className={link}>Sign out</button>
      </form>
    </main>
  );
}

function HoldingRow({ item, alerts, selected }: { item: Item; alerts: Alert[]; selected: boolean }) {
  const fresh = alerts.filter((a) => a.kind === "news" && !a.read_at && a.effects.some((e) => e.item_id === item.id)).length;
  const { quantity, price, cost, market } = item;
  const gain = quantity && price !== null && cost ? (price / cost - 1) * 100 : null;
  return (
    <li>
      <Link
        href={selected ? "/holdings" : `/holdings?item=${item.id}`}
        scroll={false}
        aria-current={selected || undefined}
        className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-3 hover:bg-wash ${selected ? "bg-wash" : ""}`}
      >
        <span className="min-w-0 leading-tight">
          <span className="block font-semibold break-words">{item.market === "topic" ? item.name : item.symbol}</span>
          <span className="text-sm text-muted">
            {item.market === "topic"
              ? "Topic"
              : quantity
                ? `${quantity.toLocaleString("en-NG", { maximumFractionDigits: 8 })} ${market === "crypto" ? "coins" : "shares"}${price !== null ? ` · ${money(quantity * price, market)}` : ""}`
                : item.name}
          </span>
          {fresh > 0 && <span className="mt-1 block text-sm font-semibold text-cloth">{fresh === 1 ? "1 new story" : `${fresh} new stories`}</span>}
        </span>
        <span className="text-right leading-tight tabular-nums">
          {item.change_pct !== null && <span className={`block font-semibold ${tone(item.change_pct)}`}>{percent(item.change_pct)}</span>}
          {gain !== null && <span className="text-sm text-muted">{`${percent(gain)} ${item.cost_from_add ? "since added" : "overall"}`}</span>}
        </span>
      </Link>
    </li>
  );
}
