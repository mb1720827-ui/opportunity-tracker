// Holdings by type: which group a share belongs to, naira amounts turned into shares, and each group's value.
import { money } from "./format";
import { weekBase, type Close } from "./markets";
import type { Item, Market } from "./types";

/** Nigerian banks offered in quick add, in the order they're shown (all on the NGX price page on 2026-12-21). */
export const BANKS = [
  { ref: "ZENITHBANK", name: "Zenith Bank" },
  { ref: "GTCO", name: "GTCO" },
  { ref: "ACCESSCORP", name: "Access Holdings" },
  { ref: "UBA", name: "UBA" },
  { ref: "FIRSTHOLDCO", name: "First HoldCo" },
  { ref: "STANBIC", name: "Stanbic IBTC" },
  { ref: "FIDELITYBK", name: "Fidelity Bank" },
  { ref: "FCMB", name: "FCMB" },
  { ref: "WEMABANK", name: "Wema Bank" },
  { ref: "STERLINGNG", name: "Sterling" },
  { ref: "ETI", name: "Ecobank" },
  { ref: "JAIZBANK", name: "Jaiz Bank" },
];

export const GROUP_ORDER = ["Bank stocks", "Oil & gas", "Telecoms", "Cement & building", "Food & drink", "Insurance", "Other NGX", "US tech", "US stocks", "Crypto"];

// NGX symbols checked against the price page on 2026-12-21. A share not listed here is "Other NGX" until the owner moves it.
const NGX: Record<string, string[]> = {
  "Bank stocks": [...BANKS.map((b) => b.ref), "ABBEYBANK", "INFINITY", "LIVINGTRUST", "NPFMCRFBK"],
  "Oil & gas": ["ARADEL", "SEPLAT", "OANDO", "TOTAL", "CONOIL", "ETERNA", "JAPAULGOLD", "DANGREF"],
  Telecoms: ["MTNN", "AIRTELAFRI"],
  "Cement & building": ["DANGCEM", "BUACEMENT", "BERGER"],
  "Food & drink": ["NESTLE", "BUAFOODS", "NB", "GUINNESS", "INTBREW", "DANGSUGAR", "NASCON", "CADBURY", "HONYFLOUR", "NNFM", "CHAMPION"],
  Insurance: ["AIICO", "CORNERST", "MANSARD", "NEM", "LASACO", "SUNUASSUR", "CUSTODIAN", "LINKASSURE", "MBENEFIT", "SOVRENINS", "FTGINSURE", "GUINEAINS", "INTENEGINS", "PRESTIGE", "REGALINS", "VERITASKAP"],
};
const NGX_GROUP = new Map(Object.entries(NGX).flatMap(([group, refs]) => refs.map((r) => [r, group] as const)));

/** The group for a new holding. `sector` is Yahoo's, for US shares. Topics have no group. */
export function groupOf(market: Market, ref: string, sector?: string | null): string | null {
  if (market === "topic") return null;
  if (market === "crypto") return "Crypto";
  if (market === "us") return sector === "Technology" || sector === "Communication Services" ? "US tech" : "US stocks";
  return NGX_GROUP.get(ref) ?? "Other NGX";
}

/** Whole shares a naira amount buys at `price`. 0 means less than one share. */
export const sharesFromNaira = (amount: number, price: number) => Math.floor(amount / price + 1e-9);

export interface GroupTotal {
  name: string;
  value: number;
  /** The same holdings at last week's closes, or null when one of them has no close from then. */
  week_value: number | null;
  week_pct: number | null;
  items: Item[];
}

/**
 * Held, priced holdings added up by group, in GROUP_ORDER. `weekAgo` has closes from 5 trading days ago keyed
 * "market:ref", and that day's dollar rate under "fx".
 */
export function groupTotals(items: Item[], usdNgn: number | null, weekAgo: Map<string, number>): GroupTotal[] {
  const groups = new Map<string, GroupTotal>();
  for (const i of items) {
    const rate = i.market === "ngx" ? 1 : usdNgn;
    if (!i.quantity || i.price === null || rate === null || i.market === "topic") continue;
    const name = i.grp ?? groupOf(i.market, i.ref) ?? "Other NGX";
    const g = groups.get(name) ?? { name, value: 0, week_value: 0, week_pct: null, items: [] };
    g.value += i.quantity * i.price * rate;
    const close = weekAgo.get(`${i.market}:${i.ref}`);
    const oldRate = i.market === "ngx" ? 1 : weekAgo.get("fx");
    g.week_value = g.week_value !== null && close !== undefined && oldRate !== undefined ? g.week_value + i.quantity * close * oldRate : null;
    g.items.push(i);
    groups.set(name, g);
  }
  const rank = (n: string) => (GROUP_ORDER.includes(n) ? GROUP_ORDER.indexOf(n) : GROUP_ORDER.length);
  return [...groups.values()]
    .map((g) => ({ ...g, week_pct: g.week_value ? (g.value / g.week_value - 1) * 100 : null }))
    .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
}

/**
 * Closes to measure the week from, keyed "market:ref" and "fx", from the stored daily closes. A holding with no stored
 * history yet is measured from its last close. `from` is null when every week is a full one.
 * shortcut: holdings added on different days can have windows of different lengths; `from` names the earliest
 * shortened one. Fine while history builds up over the first week.
 */
export function weekAgoFrom(rows: (Close & { symbol: string })[], items: Item[]): { weekAgo: Map<string, number>; from: string | null } {
  const bySymbol = new Map<string, Close[]>();
  for (const r of [...rows].sort((a, b) => a.day.localeCompare(b.day))) bySymbol.set(r.symbol, [...(bySymbol.get(r.symbol) ?? []), r]);
  const weekAgo = new Map<string, number>();
  const short: string[] = [];
  for (const [symbol, closes] of bySymbol) {
    const base = weekBase(closes);
    if (!base) continue;
    weekAgo.set(symbol, base.close);
    if (!base.full) short.push(base.day);
  }
  let fromLastClose = false;
  for (const i of items) {
    const key = `${i.market}:${i.ref}`;
    if (weekAgo.has(key) || !i.quantity || i.price === null || i.change_pct === null || i.market === "topic") continue;
    weekAgo.set(key, i.price / (1 + i.change_pct / 100));
    fromLastClose = true;
  }
  return { weekAgo, from: short.sort()[0] ?? (fromLastClose ? "last close" : null) };
}

/** The id a group's section has on the Holdings page: "bank-stocks". */
export const groupSlug = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");

export interface BankRow {
  ref: string;
  amount: string;
  unit: "shares" | "ngn";
}

/** "₦200,000" or "1,250.5" as a number above zero, or null. */
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[,\s₦]/g, "");
  const n = /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : NaN;
  return n > 0 && n <= 1e12 ? n : null;
}

/**
 * The holdings a bank quick add creates, or the first problem with it. Nothing is added unless every row is right.
 * A naira amount becomes whole shares at today's price, and that price stands in for what was paid.
 */
export function planBanks(rows: BankRow[], prices: Map<string, { name: string; price: number }>, held: Set<string>) {
  if (!rows.length) return { error: "Tap at least one bank." };
  const planned = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const bank = BANKS.find((b) => b.ref === row.ref);
    if (!bank) return { error: "Pick banks from the list." };
    if (seen.has(row.ref)) return { error: `${bank.name} is in the list twice.` };
    seen.add(row.ref);
    if (held.has(row.ref)) return { error: `${bank.name} is already on your list.` };
    const amount = parseAmount(row.amount);
    if (amount === null) return { error: `${bank.name}: use a number above zero, such as 500 or 200,000.` };
    const listed = prices.get(row.ref);
    let quantity = amount;
    if (row.unit === "ngn") {
      if (!listed) return { error: `${bank.name} has no price right now, so switch it to shares.` };
      quantity = sharesFromNaira(amount, listed.price);
      if (!quantity) return { error: `${bank.name}: ${money(amount, "ngx", Number.isInteger(amount) ? 0 : 2)} is less than one share (${money(listed.price, "ngx", 2)}).` };
    }
    planned.push({
      market: "ngx" as const,
      ref: row.ref,
      symbol: row.ref,
      name: listed?.name ?? bank.name,
      quantity,
      cost: row.unit === "ngn" ? listed!.price : null,
      cost_from_add: row.unit === "ngn",
      grp: "Bank stocks",
    });
  }
  return { rows: planned };
}
