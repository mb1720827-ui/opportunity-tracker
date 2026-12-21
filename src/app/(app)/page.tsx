import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { dotsForGroup } from "@/lib/dots";
import { ago, naira, percent, sinceText } from "@/lib/format";
import { loadTracker } from "@/lib/load";
import { nairaStrength } from "@/lib/markets";
import { isOlderThan, newsStatus } from "@/lib/status";
import type { Alert, MarketRow, Scenario } from "@/lib/types";
import { AddItem } from "../add-item";
import { Live } from "../live";
import { GroupRow, threadGrid } from "../threads";
import { CATEGORY, link, MARKET_SHORT } from "../ui";

export default function Home() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-cloth" />}>
      <HomeScreen />
    </Suspense>
  );
}

async function HomeScreen() {
  const supabase = await requireUser();
  const [{ items, alerts, state, groups, weekFrom }, pickRows] = await Promise.all([
    loadTracker(supabase),
    supabase.from("opp_scenarios").select("id, title, when_text").eq("kind", "pick").order("created_at").limit(1),
  ]);
  const pick = (pickRows.data?.[0] ?? null) as Pick<Scenario, "id" | "title" | "when_text"> | null;
  const recent = alerts.filter((a) => !isOlderThan(a.created_at, 7 * 24 * 60));
  const status = newsStatus(state);

  const value = groups.reduce((s, g) => s + g.value, 0);
  const weekValues = groups.map((g) => g.week_value);
  const weekValue = weekValues.every((v) => v !== null) ? weekValues.reduce((s, v) => s + v!, 0) : null;
  const missing = items.filter((i) => i.quantity && i.market !== "topic" && (i.price === null || (i.market !== "ngx" && !state?.usd_ngn))).length;

  // New high-impact stories first, then the newest.
  const matters = alerts
    .filter((a) => a.kind === "news" && !a.read_at)
    .sort((a, b) => Number(b.level === "high") - Number(a.level === "high"))
    .slice(0, 3);

  return (
    <>
      <section aria-label="Your money" className="cloth bg-cloth text-white">
        <div className="mx-auto max-w-xl px-2 pt-[max(env(safe-area-inset-top),1.5rem)] pb-6">
          <h1 className="px-3 text-lg">Opportunity Tracker</h1>
          {groups.length > 0 ? (
            <>
              <div className="mt-4 px-3">
                <p className="font-display text-5xl leading-none font-bold tabular-nums">{naira(value)}</p>
                <p className="mt-2 text-on-cloth">
                  {weekValue ? (
                    <>
                      <strong className="font-semibold text-white">{percent((value / weekValue - 1) * 100)}</strong> {sinceText(weekFrom)}
                    </>
                  ) : (
                    "The week's change shows once every holding has a price from a week ago"
                  )}
                  .{state?.usd_ngn ? ` $1 is ${naira(state.usd_ngn)}.` : ""}
                </p>
                {missing > 0 && <p className="mt-1 text-on-cloth">{missing === 1 ? "1 holding has" : `${missing} holdings have`} no price yet, so this total is too low.</p>}
              </div>
              <div className={`${threadGrid} mt-7 items-end px-3 pb-2 text-sm text-on-cloth`}>
                <span />
                <span className="grid grid-cols-2 leading-tight">
                  <span className="pr-2.5 text-right">Pushed down</span>
                  <span className="pl-2.5">Pushed up</span>
                </span>
                <span className="text-right">Week</span>
              </div>
              <ul>
                {groups.map((g) => (
                  <GroupRow key={g.name} group={g} dots={dotsForGroup(new Set(g.items.map((i) => i.id)), recent)} />
                ))}
              </ul>
              <p className="mt-3 px-3 text-sm text-on-cloth">Each dot is a story from the last 7 days. Bigger dots could move prices more. Yellow is new and high impact.</p>
            </>
          ) : (
            <p className="mt-6 px-3 text-xl">Add the shares and coins you hold. Claude will watch the news for them and tell you what it means.</p>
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

      <main className="mx-auto flex max-w-xl flex-col gap-9 px-5 py-7">
        <section aria-labelledby="matters">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="matters" className="text-2xl">
              What matters today
            </h2>
            <Link href="/news" className={link}>
              All news
            </Link>
          </div>
          {matters.length ? (
            <ul className="mt-2 divide-y divide-rule">
              {matters.map((a) => (
                <StoryLink key={a.id} alert={a} />
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-muted">Nothing new since you last looked. Quiet days are normal: most news doesn&apos;t touch what you hold.</p>
          )}
        </section>

        {state?.markets && (
          <section aria-labelledby="last-week">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="last-week" className="text-2xl">
                Last week
              </h2>
              <Link href="/week" className={link}>
                See the week
              </Link>
            </div>
            <ul className="mt-3 flex flex-wrap gap-2">
              {state.markets.map((m) => (
                <MarketChip key={m.key} row={m} />
              ))}
            </ul>
          </section>
        )}

        {pick && (
          <section aria-labelledby="whatif">
            <h2 id="whatif" className="text-2xl">
              What if
            </h2>
            <Link href="/what-if" className="mt-2 block rounded-xl bg-wash p-4 hover:bg-rule">
              <span className="block text-lg font-semibold">{pick.title}</span>
              <span className="text-muted">{pick.when_text}. See what each outcome could do to your holdings.</span>
            </Link>
          </section>
        )}
      </main>
    </>
  );
}

function StoryLink({ alert }: { alert: Alert }) {
  return (
    <li>
      <Link href={`/news#a-${alert.id}`} className="block py-4 hover:bg-wash">
        <span className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
          {alert.category && <span>{CATEGORY[alert.category]}</span>}
          <time dateTime={alert.created_at}>{ago(alert.created_at)}</time>
          {alert.level === "high" && <span className="rounded bg-turmeric px-1.5 font-semibold text-ink">High impact</span>}
        </span>
        <span className="mt-1 block text-lg leading-snug font-semibold">{alert.title}</span>
        <span className="mt-1 line-clamp-2 block">{alert.summary}</span>
      </Link>
    </li>
  );
}

/** One market's week. The naira is shown by its own strength, so ▲ always means the thing named got stronger. */
function MarketChip({ row }: { row: MarketRow }) {
  if (row.week_pct === null) return null;
  const pct = row.key === "naira" ? nairaStrength(row.week_pct) : row.week_pct;
  const up = pct > 0;
  return (
    <li className="rounded-full bg-wash px-3 py-1.5 font-semibold tabular-nums">
      {MARKET_SHORT[row.key]} <span className={up ? "text-up" : "text-down"}>{up ? "▲" : "▼"}</span> {percent(pct)}
    </li>
  );
}
