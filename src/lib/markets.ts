// This week: the markets that matter to a Nigerian investor, from the same free sources as the share prices.
import { whyFailed, type Failure } from "./format";
import type { MarketKey, MarketRow } from "./types";

const OUNCE_GRAMS = 31.1035;
const number = (s: string) => Number(s.replace(/[,+\s()]/g, ""));

/** The All-Share index and today's change, from the table at the top of the kwayisi NGX page. */
export function parseAsi(html: string): { value: number; change_pct: number | null } | null {
  const m = html.match(/ASI Index[\s\S]*?<tbody[^>]*><tr><td>([\d,]+(?:\.\d+)?)\s*(?:<span[^>]*>\(([-+]?[\d,.]+)\)<\/span>)?/);
  if (!m) return null;
  const value = number(m[1]);
  if (!(value > 0)) return null;
  const change = m[2] === undefined ? NaN : number(m[2]);
  return { value, change_pct: Number.isNaN(change) ? null : (change / (value - change)) * 100 };
}

export const goldPerGramNgn = (usdPerOz: number, ngnPerUsd: number) => (usdPerOz * ngnPerUsd) / OUNCE_GRAMS;

/** Gold per gram in naira for each day gold traded, using that day's dollar rate or the latest one before it. */
export function goldCloses(gold: Map<string, number>, fx: Map<string, number>): number[] {
  const fxDays = [...fx.keys()].sort();
  return [...gold.keys()].sort().flatMap((day) => {
    const rateDay = fxDays.filter((d) => d <= day).at(-1);
    return rateDay ? [goldPerGramNgn(gold.get(day)!, fx.get(rateDay)!)] : [];
  });
}

/** Latest close against the one 5 trading days before it, in %. Null with less than 6 closes. */
export function weekChange(closes: number[]): number | null {
  if (closes.length < 6) return null;
  return (closes.at(-1)! / closes.at(-6)! - 1) * 100;
}

/** Weeks running in one direction, counting weekly closes (every 5th trading day back): +2 is up two weeks running. */
export function streak(closes: number[]): number {
  const weekly: number[] = [];
  for (let i = closes.length - 1; i >= 0; i -= 5) weekly.unshift(closes[i]);
  let run = 0;
  for (let i = weekly.length - 1; i > 0; i--) {
    const step = Math.sign(weekly[i] - weekly[i - 1]);
    if (step === 0 || (run !== 0 && step !== Math.sign(run))) break;
    run += step;
  }
  return run;
}

export interface Close {
  day: string;
  close: number;
}

/**
 * The stored close to measure a week from (oldest first, today last): 5 trading days back when there are enough,
 * otherwise the oldest one (`full` false). Null with only one close.
 */
export function weekBase(stored: Close[]): (Close & { full: boolean }) | null {
  if (stored.length < 2) return null;
  const base = stored.length >= 6 ? stored[stored.length - 6] : stored[0];
  return { ...base, full: stored.length >= 6 };
}

const get = (url: string) => fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(15_000), cache: "no-store" });

interface Series {
  value: number;
  byDay: Map<string, number>;
}

async function yahooSeries(symbol: string): Promise<Series> {
  const res = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=3mo&interval=1d`);
  if (!res.ok) throw new Error(`HTTP ${res.status} from Yahoo`);
  const result = (await res.json()).chart.result[0];
  const closes: (number | null)[] = result.indicators.quote[0].close;
  const byDay = new Map<string, number>();
  (result.timestamp as number[]).forEach((t, i) => {
    const c = closes[i];
    if (c !== null && c > 0) byDay.set(new Date(t * 1000).toISOString().slice(0, 10), c);
  });
  if (!(result.meta.regularMarketPrice > 0)) throw new Error(`No price for ${symbol}`);
  return { value: result.meta.regularMarketPrice, byDay };
}

const row = (key: MarketKey, label: string, unit: MarketRow["unit"], value: number, closes: number[]): MarketRow => ({
  key,
  label,
  unit,
  value,
  week_pct: weekChange(closes),
  week_from: null,
  streak: streak(closes),
});

const sorted = (byDay: Map<string, number>) => [...byDay.keys()].sort().map((d) => byDay.get(d)!);

/**
 * The six rows of This week. The All-Share row has today's change only: the NGX page has no history, so the worker
 * works out its week from the closes it stores. A source that fails leaves its row out.
 */
export async function fetchMarkets(): Promise<{ rows: MarketRow[]; failed: Failure[]; asi: { value: number; change_pct: number | null } | null }> {
  const failed: Failure[] = [];
  const attempt = async <T,>(name: string, work: () => Promise<T>) => {
    try {
      return await work();
    } catch (err) {
      failed.push({ name, reason: whyFailed(err) });
      return undefined;
    }
  };
  const [asi, gold, brent, fx, nasdaq, btc] = await Promise.all([
    attempt("NGX All-Share", async () => {
      const found = parseAsi(await (await get("https://afx.kwayisi.org/ngx/")).text());
      if (!found) throw new Error("The NGX page has no All-Share value in it.");
      return found;
    }),
    attempt("Gold", () => yahooSeries("GC=F")),
    attempt("Brent crude", () => yahooSeries("BZ=F")),
    attempt("Naira rate", () => yahooSeries("NGN=X")),
    attempt("Nasdaq", () => yahooSeries("^IXIC")),
    attempt("Bitcoin", () => yahooSeries("BTC-USD")),
  ]);
  const rows: MarketRow[] = [];
  if (asi) rows.push({ key: "asi", label: "NGX All-Share", unit: "pts", value: asi.value, week_pct: asi.change_pct, week_from: "last close", streak: 0 });
  if (gold && fx) rows.push(row("gold", "Gold (₦ per gram)", "ngn", goldPerGramNgn(gold.value, fx.value), goldCloses(gold.byDay, fx.byDay)));
  if (brent) rows.push(row("brent", "Brent crude", "usd", brent.value, sorted(brent.byDay)));
  if (fx) rows.push(row("naira", "Naira per dollar", "ngn", fx.value, sorted(fx.byDay)));
  if (nasdaq) rows.push(row("nasdaq", "US tech (Nasdaq)", "pts", nasdaq.value, sorted(nasdaq.byDay)));
  if (btc) rows.push(row("btc", "Bitcoin", "usd", btc.value, sorted(btc.byDay)));
  return { rows, failed, asi: asi ?? null };
}

/** The All-Share row with its week measured from stored closes (oldest first, today last), when there are any. */
export function asiWeek(row: MarketRow, stored: Close[]): MarketRow {
  const base = weekBase(stored);
  if (!base) return row;
  return { ...row, week_pct: (row.value / base.close - 1) * 100, week_from: base.full ? null : base.day, streak: base.full ? streak(stored.map((s) => s.close)) : 0 };
}

/** How much the naira gained (+) or lost (-), from the % change in naira per dollar. */
export const nairaStrength = (nairaPerDollarPct: number) => (1 / (1 + nairaPerDollarPct / 100) - 1) * 100;
