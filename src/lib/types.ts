export type Market = "ngx" | "us" | "crypto" | "topic";

export interface Item {
  id: string;
  market: Market;
  ref: string;
  symbol: string;
  name: string;
  quantity: number | null;
  cost: number | null;
  price: number | null;
  change_pct: number | null;
  priced_at: string | null;
  grp: string | null;
  /** True when the amount was entered in naira: "cost" is then the price on the day it was added. */
  cost_from_add: boolean;
}
export const ITEM_COLUMNS = "id, market, ref, symbol, name, quantity, cost, price, change_pct, priced_at, grp, cost_from_add";

export type Direction = "up" | "down" | "unclear";
export type Size = "small" | "moderate" | "large";
export type Confidence = "low" | "medium" | "high";
export type Level = "high" | "watch" | "info";
export const CATEGORIES = ["central_bank", "oil", "abroad", "companies", "economy"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Effect {
  item_id: string;
  direction: Direction;
  size: Size;
  reason: string;
}

export interface NewAlert {
  kind: "news" | "price";
  level: Level;
  category?: Category | null;
  title: string;
  summary: string;
  effects: Effect[];
  horizon: string | null;
  confidence: Confidence | null;
  confidence_reason: string | null;
  watch_for: string[];
  sources: { title: string; url: string; source: string }[];
  dedupe_key: string;
}

export interface Alert extends NewAlert {
  id: string;
  created_at: string;
  read_at: string | null;
}

export interface State {
  usd_ngn: number | null;
  fx_at: string | null;
  news_at: string | null;
  worker_at: string | null;
  requested_at: string | null;
  error: string | null;
  markets: MarketRow[] | null;
  markets_at: string | null;
  week_line: string | null;
  week_notes: Partial<Record<MarketKey, string>> | null;
  digest_at: string | null;
}

export type MarketKey = "asi" | "gold" | "brent" | "naira" | "nasdaq" | "btc";

/** One row of This week. week_from is set when the week change starts later than 5 trading days ago. */
export interface MarketRow {
  key: MarketKey;
  label: string;
  value: number;
  unit: "pts" | "ngn" | "usd";
  week_pct: number | null;
  week_from: string | null;
  /** Consecutive weekly closes in one direction: +2 is up two weeks running, 0 is no run. */
  streak: number;
}

export interface Outcome {
  label: string;
  summary: string;
  effects: { item_id: string; direction: "up" | "down"; size: Size; why: string }[];
  basis: string;
}

export interface Scenario {
  id: string;
  kind: "pick" | "question";
  question: string | null;
  status: "waiting" | "done" | "failed";
  title: string | null;
  when_text: string | null;
  summary: string | null;
  outcomes: Outcome[] | null;
  sources: { title: string; url: string }[] | null;
  confidence: Confidence | null;
  free: boolean;
  error: string | null;
  created_at: string;
  answered_at: string | null;
}
