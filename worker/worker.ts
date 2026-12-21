// Runs on the owner's laptop: refreshes prices, collects news, has Claude analyse it, and sends alerts. It signs in as
// the owner, so row-level security limits it to their rows.
//   npm run worker             keeps running
//   npm run worker -- --once   one check, then stops
//   npm run worker -- --dry    one check with sample holdings: prints the result, and uses no database
//   npm run worker -- --dry-digest           the daily run with sample holdings, printed, no database
//   npm run worker -- --dry-ask "what if…"   one What-if question with sample holdings, printed, no database
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { adviceProblem, priceAlert } from "../src/lib/alerts";
import { Analysis, buildPrompt, toAlerts } from "../src/lib/analyse";
import { isUsageLimit, runClaude } from "../src/lib/claude";
import { collect, LOOKBACK_DAYS, type Article } from "../src/lib/news";
import { groupOf } from "../src/lib/holdings";
import { asiWeek, fetchMarkets, type Close } from "../src/lib/markets";
import { refreshPrices, yahooSector } from "../src/lib/prices";
import { notify } from "../src/lib/push";
import { digestDue, lagosDay } from "../src/lib/status";
import { ITEM_COLUMNS, type Item, type MarketRow, type NewAlert, type Scenario, type State } from "../src/lib/types";
import { buildDigestPrompt, buildWhatIfPrompt, cleanNotes, Digest, ScenarioDraft, toScenario } from "../src/lib/whatif";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const BATCH = 100; // headlines per Claude call
const BATCHES = 3; // Claude calls per check
const POLL_MS = 60_000;
const EVERY_MS = Math.max(15, Number(process.env.OPP_EVERY_MINUTES) || 60) * 60_000;

const instructions = readFileSync(join(import.meta.dirname, "prompt.md"), "utf8");
const whatIfRules = readFileSync(join(import.meta.dirname, "whatif.md"), "utf8");
const log = (message: string) => console.log(`[${new Date().toLocaleString("en-GB")}] ${message}`);
const required = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} in .env.local (see .env.example)`);
  return value;
};
/** Supabase returns errors instead of throwing them. */
function ok<T>({ data, error }: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (error) throw new Error(`Database: ${error.message}`);
  return data as NonNullable<T>;
}

async function saveAlerts(db: SupabaseClient, alerts: NewAlert[]): Promise<{ id: string; level: string; title: string; summary: string }[]> {
  if (!alerts.length) return [];
  return ok(await db.from("opp_alerts").upsert(alerts, { onConflict: "user_id,dedupe_key", ignoreDuplicates: true }).select("id, level, title, summary"));
}

const FREE_NOTE = " Drafted by a free model (FreeLLMAPI) while your Claude limit was reached, so check the sources.";

/** Has Claude read the waiting headlines, newest first. Whatever it doesn't get to stays waiting for the next check. */
async function analyse(db: SupabaseClient, items: Item[]) {
  const oldest = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000).toISOString();
  const saved = [];
  let usedFree = false;
  for (let n = 0; n < BATCHES; n++) {
    const waiting: Article[] = ok(
      await db.from("opp_articles").select("key, title, url, source, snippet, published_at").is("analysed_at", null).gte("published_at", oldest).order("published_at", { ascending: false }).limit(BATCH),
    );
    if (!waiting.length) break;
    const recent: { title: string }[] = ok(await db.from("opp_alerts").select("title").eq("kind", "news").order("created_at", { ascending: false }).limit(30));
    const { value, free } = await runClaude(buildPrompt(instructions, items, waiting, recent.map((r) => r.title), new Date()), Analysis);
    const { alerts, rejected } = toAlerts(value.stories, items, waiting);
    if (free) for (const a of alerts) a.confidence_reason = `${a.confidence_reason ?? ""}${FREE_NOTE}`.trim();
    usedFree ||= free;
    for (const r of rejected) log(`Left out: ${r}`);
    saved.push(...(await saveAlerts(db, alerts)));
    for (let i = 0; i < waiting.length; i += 25) // keys go in the URL, so keep each request short
      ok(await db.from("opp_articles").update({ analysed_at: new Date().toISOString() }).in("key", waiting.slice(i, i + 25).map((a) => a.key)).select("key"));
    log(`${free ? "The free models" : "Claude"} read ${waiting.length} headlines and found ${alerts.length} stories.`);
    if (waiting.length < BATCH) break;
  }
  return { saved, usedFree };
}

/** Gives every holding without a group the group for its type. */
async function fillGroups(db: SupabaseClient, items: Item[]) {
  for (const i of items.filter((x) => x.grp === null && x.market !== "topic")) {
    const sector = i.market === "us" ? await yahooSector(i.ref).catch(() => null) : null;
    i.grp = groupOf(i.market, i.ref, sector);
    ok(await db.from("opp_items").update({ grp: i.grp }).eq("id", i.id).select("id"));
  }
}

/** This week's rows, and one close a day for the All-Share, the naira rate and every held share. */
async function updateMarkets(db: SupabaseClient, items: Item[]): Promise<{ rows: MarketRow[]; failed: { name: string; reason: string }[] }> {
  const { rows, failed, asi } = await fetchMarkets();
  const day = lagosDay(new Date());
  const naira = rows.find((r) => r.key === "naira");
  const closes = [
    ...(asi ? [{ symbol: "asi", day, close: asi.value }] : []),
    ...(naira ? [{ symbol: "fx", day, close: naira.value }] : []),
    ...items.filter((i) => i.quantity && i.price !== null && i.market !== "topic").map((i) => ({ symbol: `${i.market}:${i.ref}`, day, close: i.price! })),
  ];
  if (closes.length) ok(await db.from("opp_market_days").upsert(closes, { onConflict: "user_id,symbol,day" }).select("day"));
  const stored: Close[] = ok(await db.from("opp_market_days").select("day, close").eq("symbol", "asi").order("day", { ascending: false }).limit(30));
  const withWeek = rows.map((r) => (r.key === "asi" ? asiWeek(r, stored.reverse()) : r));
  ok(await db.from("opp_market_days").delete().lt("day", lagosDay(new Date(Date.now() - 60 * 86_400_000))).select("day"));
  return { rows: withWeek, failed };
}

async function check(db: SupabaseClient) {
  const { items, failed } = await refreshPrices(db);
  await fillGroups(db, items).catch((err) => log(`Couldn't set groups: ${err instanceof Error ? err.message : err}`));
  let markets: MarketRow[] | null = null;
  try {
    const m = await updateMarkets(db, items);
    markets = m.rows.length ? m.rows : null;
    failed.push(...m.failed);
  } catch (err) {
    log(`Market rows failed: ${err instanceof Error ? err.message : err}`);
  }
  let error: string | null = null;
  const saved = await saveAlerts(db, items.flatMap((i) => priceAlert(i, new Date()) ?? []));
  if (items.length) {
    const news = await collect(items);
    failed.push(...news.failed);
    if (news.articles.length) ok(await db.from("opp_articles").upsert(news.articles, { onConflict: "user_id,key", ignoreDuplicates: true }).select("key"));
    try {
      const result = await analyse(db, items);
      saved.push(...result.saved);
      if (result.usedFree) error = "Your Claude usage limit is reached, so free models drafted the latest stories. They are less reliable: check the sources.";
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log(`Analysis failed: ${message}`);
      error = isUsageLimit(message)
        ? "Your Claude usage limit is reached, and the free models didn't answer either (is the FreeLLMAPI app open?). Headlines are saved for the next check."
        : "Claude couldn't read the latest headlines. They are saved for the next check. The reason is in worker.log.";
    }
  }
  if (failed.length) log(`Didn't load: ${failed.map((f) => `${f.name} (${f.reason})`).join(", ")}`);
  if (!error && failed.length) error = `These didn't load on the last check: ${failed.map((f) => f.name).join(", ")}.`;
  const now = new Date().toISOString();
  ok(await db.from("opp_state").upsert({ news_at: now, worker_at: now, error, ...(markets ? { markets, markets_at: now } : {}) }).select("user_id"));
  ok(await db.from("opp_articles").delete().lt("created_at", new Date(Date.now() - 30 * 86_400_000).toISOString()).select("key"));

  const high = saved.filter((a) => a.level === "high");
  if (high.length) {
    const more = high.length > 1 ? ` (and ${high.length - 1} more)` : "";
    const sent = await notify(db, { title: `${high[0].title}${more}`, body: high[0].summary, url: `/news#a-${high[0].id}` });
    log(`Sent an alert to ${sent} device${sent === 1 ? "" : "s"}.`);
  }
  log(`Check done: ${items.length} items, ${saved.length} new alerts (${high.length} high).`);
}

async function loadItems(db: SupabaseClient): Promise<Item[]> {
  return ok(await db.from("opp_items").select(ITEM_COLUMNS).order("created_at"));
}

/** The daily run: the week in one line, a note per market row, and the app's What-if picks. */
async function digest(db: SupabaseClient) {
  const state: Pick<State, "markets"> = ok(await db.from("opp_state").select("markets").single());
  const items = await loadItems(db);
  if (!items.some((i) => i.quantity)) return;
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const recent: { title: string }[] = ok(await db.from("opp_alerts").select("title").eq("kind", "news").gte("created_at", since).order("created_at", { ascending: false }).limit(30));
  const { value, free } = await runClaude(buildDigestPrompt(whatIfRules, items, state.markets ?? [], recent.map((r) => r.title), new Date()), Digest);
  const picks = value.picks.flatMap((p) => {
    const s = toScenario(p, items);
    if ("error" in s) log(`Left out the pick "${p.title}": it read as advice.`);
    return "value" in s ? [{ kind: "pick", status: "done", ...s.value, free, answered_at: new Date().toISOString() }] : [];
  });
  ok(await db.from("opp_scenarios").delete().eq("kind", "pick").select("id"));
  if (picks.length) ok(await db.from("opp_scenarios").insert(picks).select("id"));
  const weekLine = adviceProblem(value.week_line) ? null : value.week_line;
  ok(await db.from("opp_state").upsert({ week_line: weekLine, week_notes: cleanNotes(value.notes), digest_at: new Date().toISOString() }).select("user_id"));
  log(`${free ? "The free models" : "Claude"} wrote the daily run: ${picks.length} What-if picks.`);
}

/** Answers the oldest waiting What-if question, and keeps the last 20. */
async function answerQuestion(db: SupabaseClient) {
  const waiting: Pick<Scenario, "id" | "question">[] = ok(await db.from("opp_scenarios").select("id, question").eq("kind", "question").eq("status", "waiting").order("created_at").limit(1));
  if (!waiting.length) return;
  const q = waiting[0];
  const items = await loadItems(db);
  let update: Partial<Scenario>;
  try {
    const { value, free } = await runClaude(buildWhatIfPrompt(whatIfRules, items, q.question!, new Date()), ScenarioDraft);
    const s = toScenario(value, items);
    update = "value" in s ? { status: "done", ...s.value, free } : { status: "failed", error: s.error };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log(`What-if question failed: ${message}`);
    update = { status: "failed", error: isUsageLimit(message) ? "Your Claude limit is reached and the free models didn't answer. Ask again later." : "Claude couldn't answer this time. Ask it again." };
  }
  ok(await db.from("opp_scenarios").update({ ...update, answered_at: new Date().toISOString() }).eq("id", q.id).select("id"));
  log(`Answered a What-if question (${update.status}).`);
  const old: { id: string }[] = ok(await db.from("opp_scenarios").select("id").eq("kind", "question").order("created_at", { ascending: false }).range(20, 200));
  if (old.length) ok(await db.from("opp_scenarios").delete().in("id", old.map((o) => o.id)).select("id"));
}

const sampleItems = (): Item[] => {
  const sample = (id: string, market: Item["market"], symbol: string, name: string, quantity: number | null, grp: string | null): Item => ({ id, market, ref: symbol, symbol, name, quantity, cost: null, price: null, change_pct: null, priced_at: null, grp, cost_from_add: false });
  return [sample("a", "ngx", "ZENITHBANK", "Zenith Bank", 100, "Bank stocks"), sample("g", "ngx", "GTCO", "Guaranty Trust Holding", 50, "Bank stocks"), sample("b", "ngx", "ARADEL", "Aradel Holdings", 10, "Oil & gas"), sample("c", "us", "AAPL", "Apple Inc.", 1, "US tech"), sample("d", "topic", "CBN interest rate", "CBN interest rate", null, null)];
};

async function dryDigest() {
  const items = sampleItems();
  const { rows } = await fetchMarkets();
  const { value, free } = await runClaude(buildDigestPrompt(whatIfRules, items, rows, [], new Date()), Digest);
  log(free ? "Drafted by the free models." : "Drafted by Claude.");
  console.log(JSON.stringify({ week_line: value.week_line, week_line_advice: adviceProblem(value.week_line), notes: cleanNotes(value.notes), dropped_notes: Object.keys(value.notes).filter((k) => !(k in cleanNotes(value.notes))), picks: value.picks.map((p) => toScenario(p, items)) }, null, 2));
}

async function dryAsk(question: string) {
  const items = sampleItems();
  const { value, free } = await runClaude(buildWhatIfPrompt(whatIfRules, items, question, new Date()), ScenarioDraft);
  log(free ? "Drafted by the free models." : "Drafted by Claude.");
  console.log(JSON.stringify(toScenario(value, items), null, 2));
}

async function dryRun() {
  const items = sampleItems();
  const { articles, failed } = await collect(items);
  const batch = articles.sort((a, b) => b.published_at.localeCompare(a.published_at)).slice(0, BATCH);
  log(`Collected ${articles.length} headlines. Didn't load: ${failed.map((f) => `${f.name} (${f.reason})`).join(", ") || "nothing"}. Claude is reading ${batch.length}.`);
  const { value, free } = await runClaude(buildPrompt(instructions, items, batch, [], new Date()), Analysis);
  log(free ? "Drafted by the free models." : "Drafted by Claude.");
  console.log(JSON.stringify(toAlerts(value.stories, items, batch), null, 2));
}

async function main() {
  if (process.argv.includes("--dry")) return dryRun();
  if (process.argv.includes("--dry-digest")) return dryDigest();
  const ask = process.argv.indexOf("--dry-ask");
  if (ask !== -1) return dryAsk(process.argv[ask + 1] ?? "What if the CBN raises its rate by 1%?");
  const db = createClient(required("NEXT_PUBLIC_SUPABASE_URL"), required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), { auth: { persistSession: false } });
  const { error } = await db.auth.signInWithPassword({ email: required("OPP_EMAIL"), password: required("OPP_PASSWORD") });
  if (error) throw new Error(`Couldn't sign in as OPP_EMAIL: ${error.message}`);
  if (process.argv.includes("--once")) return check(db).finally(() => db.auth.signOut({ scope: "local" }));

  log(`Worker running. It checks every ${EVERY_MS / 60_000} minutes.`);
  let last = 0;
  let digestTried = 0;
  for (;;) {
    const job = async (name: string, work: () => Promise<unknown>) => {
      try {
        await work();
      } catch (err) {
        log(`${name} failed: ${err instanceof Error ? err.message : err}`); // usually no internet: try again in a minute
      }
    };
    let state: Pick<State, "requested_at" | "digest_at"> | null = null;
    await job("Check", async () => {
      ok(await db.from("opp_state").upsert({ worker_at: new Date().toISOString() }).select("user_id"));
      state = ok(await db.from("opp_state").select("requested_at, digest_at").single());
      const asked = state!.requested_at !== null && new Date(state!.requested_at).getTime() > last;
      if (asked || Date.now() - last >= EVERY_MS) {
        last = Date.now();
        await check(db);
      }
    });
    // A failed daily run waits an hour before trying again, so a lasting problem doesn't use Claude every minute.
    if (state && digestDue((state as Pick<State, "digest_at">).digest_at) && Date.now() - digestTried >= 60 * 60_000) {
      digestTried = Date.now();
      await job("Daily run", () => digest(db));
    }
    await job("What-if question", () => answerQuestion(db));
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

main().catch((err) => {
  log(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
