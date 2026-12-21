import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { naira } from "@/lib/format";
import { portfolio } from "@/lib/prices";
import { isOlderThan, newsStatus } from "@/lib/status";
import { ITEM_COLUMNS, type Alert, type Item, type State } from "@/lib/types";
import { markAllRead, signOut } from "./actions";
import { AddItem } from "./add-item";
import { AlertItem } from "./alert-list";
import { ItemPanel } from "./item-panel";
import { Live } from "./live";
import { PushToggle } from "./push-toggle";
import { dotsFor, ItemRow, threadGrid } from "./threads";
import { DISCLAIMER } from "./ui";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-cloth lg:w-[30rem]" />}>
      <Tracker searchParams={searchParams} />
    </Suspense>
  );
}

const ORDER = { ngx: 0, us: 1, crypto: 2, topic: 3 };

async function Tracker({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const supabase = await requireUser();
  const [itemRows, alertRows, stateRow, { item: picked }] = await Promise.all([
    supabase.from("opp_items").select(ITEM_COLUMNS).order("created_at"),
    supabase.from("opp_alerts").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("opp_state").select("*").maybeSingle(),
    searchParams,
  ]);
  if (itemRows.error || alertRows.error || stateRow.error) throw new Error("Couldn't load your tracker.");
  // What you hold first, then by market.
  const items = (itemRows.data as Item[]).sort((a, b) => Number(!a.quantity) - Number(!b.quantity) || ORDER[a.market] - ORDER[b.market]);
  // New high-impact stories lead; the rest stay newest first.
  const urgent = (a: Alert) => Number(a.level === "high" && !a.read_at);
  const alerts = (alertRows.data as Alert[]).sort((a, b) => urgent(b) - urgent(a));
  const state = stateRow.data as State | null;

  const byId = new Map(items.map((i) => [i.id, i]));
  const selected = typeof picked === "string" ? byId.get(picked) : undefined;
  const shown = selected ? alerts.filter((a) => a.effects.some((e) => e.item_id === selected.id)) : alerts;
  const recent = alerts.filter((a) => !isOlderThan(a.created_at, 7 * 24 * 60));
  const total = portfolio(items, state?.usd_ngn ?? null);
  const status = newsStatus(state);

  return (
    <div className="lg:grid lg:grid-cols-[30rem_minmax(0,1fr)]">
      <section aria-label="What you hold and follow" className="cloth bg-cloth text-white lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto">
        <div className="mx-auto max-w-lg px-2 pt-[max(env(safe-area-inset-top),1.5rem)] pb-6 lg:px-4">
          <h1 className="px-3 text-lg">Opportunity Tracker</h1>
          {items.some((i) => i.quantity) && (
            <div className="mt-4 px-3">
              <p className="font-display text-5xl leading-none font-bold">{naira(total.value)}</p>
              <p className="mt-2 text-on-cloth">
                {Math.round(total.today) === 0 ? "No change since the last close" : `${total.today > 0 ? "Up" : "Down"} ${naira(Math.abs(total.today))} on the latest day`}
                {total.gain !== null && `, ${total.gain >= 0 ? "up" : "down"} ${naira(Math.abs(total.gain))} since you bought`}.
                {state?.usd_ngn ? ` $1 is ${naira(state.usd_ngn)}.` : ""}
              </p>
              {total.missing > 0 && <p className="mt-1 text-on-cloth">{total.missing === 1 ? "1 holding has" : `${total.missing} holdings have`} no price yet, so this total is too low.</p>}
            </div>
          )}

          {items.length > 0 ? (
            <>
              <div className={`${threadGrid} mt-7 items-end px-3 pb-2 text-sm text-on-cloth`}>
                <span />
                <span className="grid grid-cols-2 leading-tight">
                  <span className="pr-2.5 text-right">Pushed down</span>
                  <span className="pl-2.5">Pushed up</span>
                </span>
                <span className="text-right">Latest day</span>
              </div>
              <ul>
                {items.map((i) => (
                  <ItemRow key={i.id} item={i} dots={dotsFor(i.id, recent)} selected={i.id === selected?.id} />
                ))}
              </ul>
              <p className="mt-3 px-3 text-sm text-on-cloth">Each dot is a story from the last 7 days. Bigger dots could move the price more. Yellow is new and high impact. A ring means it could go either way.</p>
            </>
          ) : (
            <p className="mt-6 px-3 text-xl">Add the shares, funds and coins you hold. Claude will watch the news for them.</p>
          )}

          <div className="mt-5 flex flex-wrap gap-3 px-3">
            <AddItem />
            {items.length > 0 && <Live pricesOld={!state?.fx_at || isOlderThan(state.fx_at, 30)} checking={status.checking} />}
          </div>
          {items.length > 0 && (
            <p role="status" className="mt-4 px-3 text-on-cloth">
              {status.text}
            </p>
          )}
        </div>
      </section>

      <main className="mx-auto w-full max-w-3xl px-2 py-6 lg:px-8">
        {selected && <ItemPanel key={selected.id} item={selected} />}
        <div className="flex items-center justify-between gap-3 px-3">
          <h2 className="text-2xl">{selected ? `Stories about ${selected.symbol}` : "What the news could mean"}</h2>
          {alerts.some((a) => !a.read_at) && (
            <form action={markAllRead}>
              <button className="rounded-lg px-2 py-2 font-semibold whitespace-nowrap text-cloth underline underline-offset-4 hover:bg-wash">Mark all as read</button>
            </form>
          )}
        </div>
        {shown.length > 0 ? (
          <ul className="mt-2 divide-y divide-rule">
            {shown.map((a) => (
              <AlertItem key={a.id} alert={a} items={byId} />
            ))}
          </ul>
        ) : (
          <p className="mt-3 max-w-[60ch] px-3 text-muted">
            {items.length ? "No stories yet. Most news doesn't matter to what you hold, so quiet days are normal." : "Stories appear here once you add something to your list."}
          </p>
        )}
        <footer className="mt-8 flex flex-col gap-5 border-t border-rule px-3 pt-6">
          <PushToggle />
          <p className="max-w-[68ch] text-sm text-muted">{DISCLAIMER}</p>
          <form action={signOut}>
            <button className="py-1 font-semibold text-cloth underline underline-offset-4">Sign out</button>
          </form>
        </footer>
      </main>
    </div>
  );
}
