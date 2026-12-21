// Runs on the owner's laptop: refreshes prices, collects news, has Claude analyse it, and sends alerts. It signs in as
// the owner, so row-level security limits it to their rows.
//   npm run worker             keeps running
//   npm run worker -- --once   one check, then stops
//   npm run worker -- --dry    one check with sample holdings: prints the result, and uses no database
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { priceAlert } from "../src/lib/alerts";
import { Analysis, buildPrompt, toAlerts } from "../src/lib/analyse";
import { isUsageLimit, runClaude } from "../src/lib/claude";
import { collect, LOOKBACK_DAYS, type Article } from "../src/lib/news";
import { refreshPrices } from "../src/lib/prices";
import { notify } from "../src/lib/push";
import type { Item, NewAlert, State } from "../src/lib/types";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const BATCH = 100; // headlines per Claude call
const BATCHES = 3; // Claude calls per check
const POLL_MS = 60_000;
const EVERY_MS = Math.max(15, Number(process.env.OPP_EVERY_MINUTES) || 60) * 60_000;

const instructions = readFileSync(join(import.meta.dirname, "prompt.md"), "utf8");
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

async function check(db: SupabaseClient) {
  const { items, failed } = await refreshPrices(db);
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
  ok(await db.from("opp_state").upsert({ news_at: new Date().toISOString(), worker_at: new Date().toISOString(), error }).select("user_id"));
  ok(await db.from("opp_articles").delete().lt("created_at", new Date(Date.now() - 30 * 86_400_000).toISOString()).select("key"));

  const high = saved.filter((a) => a.level === "high");
  if (high.length) {
    const more = high.length > 1 ? ` (and ${high.length - 1} more)` : "";
    const sent = await notify(db, { title: `${high[0].title}${more}`, body: high[0].summary, url: `/#a-${high[0].id}` });
    log(`Sent an alert to ${sent} device${sent === 1 ? "" : "s"}.`);
  }
  log(`Check done: ${items.length} items, ${saved.length} new alerts (${high.length} high).`);
}

async function dryRun() {
  const sample = (id: string, market: Item["market"], symbol: string, name: string, quantity: number | null): Item => ({ id, market, ref: symbol, symbol, name, quantity, cost: null, price: null, change_pct: null, priced_at: null });
  const items = [sample("a", "ngx", "ZENITHBANK", "Zenith Bank", 100), sample("b", "ngx", "ARADEL", "Aradel Holdings", 10), sample("c", "us", "AAPL", "Apple Inc.", 1), sample("d", "topic", "CBN interest rate", "CBN interest rate", null)];
  const { articles, failed } = await collect(items);
  const batch = articles.sort((a, b) => b.published_at.localeCompare(a.published_at)).slice(0, BATCH);
  log(`Collected ${articles.length} headlines. Didn't load: ${failed.map((f) => `${f.name} (${f.reason})`).join(", ") || "nothing"}. Claude is reading ${batch.length}.`);
  const { value, free } = await runClaude(buildPrompt(instructions, items, batch, [], new Date()), Analysis);
  log(free ? "Drafted by the free models." : "Drafted by Claude.");
  console.log(JSON.stringify(toAlerts(value.stories, items, batch), null, 2));
}

async function main() {
  if (process.argv.includes("--dry")) return dryRun();
  const db = createClient(required("NEXT_PUBLIC_SUPABASE_URL"), required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), { auth: { persistSession: false } });
  const { error } = await db.auth.signInWithPassword({ email: required("OPP_EMAIL"), password: required("OPP_PASSWORD") });
  if (error) throw new Error(`Couldn't sign in as OPP_EMAIL: ${error.message}`);
  if (process.argv.includes("--once")) return check(db).finally(() => db.auth.signOut({ scope: "local" }));

  log(`Worker running. It checks every ${EVERY_MS / 60_000} minutes.`);
  let last = 0;
  for (;;) {
    try {
      ok(await db.from("opp_state").upsert({ worker_at: new Date().toISOString() }).select("user_id"));
      const state: Pick<State, "requested_at"> = ok(await db.from("opp_state").select("requested_at").single());
      const asked = state.requested_at !== null && new Date(state.requested_at).getTime() > last;
      if (asked || Date.now() - last >= EVERY_MS) {
        last = Date.now();
        await check(db);
      }
    } catch (err) {
      log(`Check failed: ${err instanceof Error ? err.message : err}`); // usually no internet: try again in a minute
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

main().catch((err) => {
  log(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
