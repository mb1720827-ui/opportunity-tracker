// Prices from free public sources. NGX and Yahoo are unofficial and can break: a failure keeps the last known price.
import type { SupabaseClient } from "@supabase/supabase-js";
import { whyFailed, type Failure } from "./format";
import { ITEM_COLUMNS, type Item, type Market } from "./types";

export interface Price {
  name: string;
  price: number;
  change_pct: number | null;
}

const get = (url: string) => fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(15_000), cache: "no-store" });
async function getJson(url: string) {
  const res = await get(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
  return res.json();
}

const number = (s: string) => (s.trim() ? Number(s.replace(/[,+\s]/g, "")) : NaN);

/** Rows of the afx.kwayisi.org price table: ticker, name, volume, price, change in naira. */
export function parseNgx(html: string): Map<string, Price> {
  const rows = new Map<string, Price>();
  const row = /<tr><td><a [^>]*>([A-Z0-9&;.-]+)<\/a><td><a [^>]*>([^<]+)<\/a><td>[^<]*<td>([\d,.]+)<td[^>]*>([^<]*)/g;
  for (const [, symbol, name, priceText, changeText] of html.matchAll(row)) {
    const price = number(priceText);
    const change = number(changeText);
    if (!(price > 0)) continue;
    rows.set(symbol, { name: name.replace(/&amp;/g, "&").trim(), price, change_pct: Number.isNaN(change) ? null : (change / (price - change)) * 100 });
  }
  return rows;
}

export async function ngxPrices(): Promise<Map<string, Price>> {
  const pages = await Promise.all(["https://afx.kwayisi.org/ngx/", "https://afx.kwayisi.org/ngx/?page=2"].map(async (u) => parseNgx(await (await get(u)).text())));
  const all = new Map(pages.flatMap((p) => [...p]));
  if (!all.size) throw new Error("The NGX price page has no prices in it.");
  return all;
}

async function yahooPrice(symbol: string): Promise<Price> {
  const { chart } = await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`);
  const m = chart.result[0].meta;
  if (!(m.regularMarketPrice > 0)) throw new Error(`No price for ${symbol}`);
  const prev = m.chartPreviousClose;
  return { name: m.longName ?? m.shortName ?? symbol, price: m.regularMarketPrice, change_pct: prev > 0 ? (m.regularMarketPrice / prev - 1) * 100 : null };
}

async function coinPrices(ids: string[]): Promise<Map<string, Price>> {
  const data = await getJson(`https://api.coingecko.com/api/v3/simple/price?${new URLSearchParams({ ids: ids.join(","), vs_currencies: "usd", include_24hr_change: "true" })}`);
  return new Map(ids.filter((id) => data[id]?.usd > 0).map((id) => [id, { name: id, price: data[id].usd, change_pct: data[id].usd_24h_change ?? null }]));
}

/** Fetches and saves the price of every item and the dollar rate. Returns the items with whatever could be refreshed. */
export async function refreshPrices(supabase: SupabaseClient): Promise<{ items: Item[]; failed: Failure[] }> {
  const { data, error } = await supabase.from("opp_items").select(ITEM_COLUMNS).order("created_at");
  if (error) throw new Error(`Couldn't read your holdings: ${error.message}`);
  const items = data as Item[];
  const of = (market: Market) => items.filter((i) => i.market === market).map((i) => i.ref);
  const failed: Failure[] = [];
  const attempt = async <T,>(name: string, work: () => Promise<T>) => {
    try {
      return await work();
    } catch (err) {
      failed.push({ name, reason: whyFailed(err) });
      return undefined;
    }
  };

  const [ngx, coins, dollar, ...us] = await Promise.all([
    of("ngx").length ? attempt("NGX prices", ngxPrices) : undefined,
    of("crypto").length ? attempt("Crypto prices", () => coinPrices(of("crypto"))) : undefined,
    attempt("Dollar rate", () => yahooPrice("NGN=X")),
    ...of("us").map(async (ref) => [ref, await attempt(`${ref} price`, () => yahooPrice(ref))] as const),
  ]);
  const usPrices = new Map(us);

  const priced_at = new Date().toISOString();
  const fresh = items.map((i) => {
    const p = i.market === "ngx" ? ngx?.get(i.ref) : i.market === "crypto" ? coins?.get(i.ref) : usPrices.get(i.ref);
    return p ? { ...i, price: p.price, change_pct: p.change_pct, priced_at } : i;
  });
  await Promise.all([
    ...fresh
      .filter((i) => i.priced_at === priced_at)
      .map((i) => supabase.from("opp_items").update({ price: i.price, change_pct: i.change_pct, priced_at }).eq("id", i.id)),
    dollar ? supabase.from("opp_state").upsert({ usd_ngn: dollar.price, fx_at: priced_at }) : undefined,
  ]);
  return { items: fresh, failed };
}

/** Value, today's change and total gain in naira. `missing` counts holdings that can't be priced, so they aren't shown as ₦0. */
export function portfolio(items: Item[], usdNgn: number | null) {
  let value = 0;
  let today = 0;
  let gain: number | null = null;
  let missing = 0;
  for (const i of items) {
    if (!i.quantity) continue;
    const rate = i.market === "ngx" ? 1 : usdNgn;
    if (i.price === null || rate === null) {
      missing++;
      continue;
    }
    const worth = i.quantity * i.price * rate;
    value += worth;
    if (i.change_pct !== null) today += worth - worth / (1 + i.change_pct / 100);
    if (i.cost !== null) gain = (gain ?? 0) + i.quantity * (i.price - i.cost) * rate;
  }
  return { value, today, gain, missing };
}

export interface Match {
  market: Market;
  ref: string;
  symbol: string;
  name: string;
  /** Yahoo's sector, for US shares: decides "US tech" or "US stocks". */
  sector?: string;
}

/** Yahoo's sector for a US ticker, or null. */
export async function yahooSector(ref: string): Promise<string | null> {
  const d = await getJson(`https://query1.finance.yahoo.com/v1/finance/search?${new URLSearchParams({ q: ref, quotesCount: "3", newsCount: "0" })}`);
  return (d.quotes as { symbol: string; sector?: string }[]).find((q) => q.symbol === ref)?.sector ?? null;
}

/** Looks a name or ticker up on the NGX, US markets and CoinGecko. A source that's down just adds no results. */
export async function searchMarkets(query: string): Promise<Match[]> {
  const q = query.toLowerCase();
  const found = await Promise.allSettled([
    ngxPrices().then((rows) =>
      [...rows]
        .filter(([symbol, p]) => symbol.toLowerCase().startsWith(q) || p.name.toLowerCase().includes(q))
        .slice(0, 6)
        .map(([symbol, p]): Match => ({ market: "ngx", ref: symbol, symbol, name: p.name })),
    ),
    getJson(`https://query1.finance.yahoo.com/v1/finance/search?${new URLSearchParams({ q: query, quotesCount: "8", newsCount: "0" })}`).then((d) =>
      (d.quotes as { symbol: string; shortname?: string; longname?: string; quoteType: string; sector?: string }[])
        // A dot means a listing outside the US (AAPL.MX), priced in another currency.
        .filter((r) => ["EQUITY", "ETF"].includes(r.quoteType) && !r.symbol.includes("."))
        .slice(0, 4)
        .map((r): Match => ({ market: "us", ref: r.symbol, symbol: r.symbol, name: r.longname ?? r.shortname ?? r.symbol, sector: r.sector })),
    ),
    getJson(`https://api.coingecko.com/api/v3/search?${new URLSearchParams({ query })}`).then((d) =>
      (d.coins as { id: string; symbol: string; name: string; market_cap_rank: number | null }[])
        .filter((c) => c.market_cap_rank && c.market_cap_rank <= 500)
        .slice(0, 3)
        .map((c): Match => ({ market: "crypto", ref: c.id, symbol: c.symbol.toUpperCase(), name: c.name })),
    ),
  ]);
  const exact = (m: Match) => Number(m.symbol.toLowerCase() === q);
  return found.flatMap((f) => (f.status === "fulfilled" ? f.value : [])).sort((a, b) => exact(b) - exact(a));
}
