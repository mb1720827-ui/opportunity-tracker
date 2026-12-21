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
}
export const ITEM_COLUMNS = "id, market, ref, symbol, name, quantity, cost, price, change_pct, priced_at";

export type Direction = "up" | "down" | "unclear";
export type Size = "small" | "moderate" | "large";
export type Confidence = "low" | "medium" | "high";
export type Level = "high" | "watch" | "info";

export interface Effect {
  item_id: string;
  direction: Direction;
  size: Size;
  reason: string;
}

export interface NewAlert {
  kind: "news" | "price";
  level: Level;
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
}
