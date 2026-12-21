import type { Market } from "./types";

/** "₦1,043.50", "$337.76", "$0.0421". Naira for NGX, dollars for everything else. */
export function money(amount: number, market: Market, digits?: number): string {
  const max = digits ?? (Math.abs(amount) < 1 ? 4 : 2);
  return `${amount < 0 ? "-" : ""}${market === "ngx" ? "₦" : "$"}${Math.abs(amount).toLocaleString("en-NG", { minimumFractionDigits: Math.min(max, 2), maximumFractionDigits: max })}`;
}

export const naira = (amount: number) => money(amount, "ngx", 0);
export const percent = (p: number) => `${p > 0 ? "+" : ""}${p.toFixed(1)}%`;

/** A source that didn't load, and why: kept for worker.log. */
export interface Failure {
  name: string;
  reason: string;
}

/** "timed out", "ENOTFOUND (fetch failed)", "HTTP 403": short enough for a log line. */
export function whyFailed(err: unknown): string {
  const e = err as { name?: string; message?: string; cause?: { code?: string; message?: string } };
  if (e?.name === "TimeoutError") return "timed out";
  const cause = e?.cause?.code ?? e?.cause?.message;
  return (cause ? `${cause} (${e.message})` : (e?.message ?? String(err))).slice(0, 160);
}

/** "just now", "12 min ago", "3 h ago", then a date in Lagos time. */
export function ago(iso: string, now = Date.now()): string {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
}

/** ₦4.21m, ₦850k, ₦12,340: for rows with little room. */
export function nairaShort(amount: number): string {
  const a = Math.abs(amount);
  const short = (n: number, unit: string) => `₦${Number(n.toPrecision(3)).toLocaleString("en-NG")}${unit}`;
  if (a >= 1e9) return short(amount / 1e9, "bn");
  if (a >= 1e6) return short(amount / 1e6, "m");
  if (a >= 1e5) return `₦${Math.round(amount / 1e3)}k`;
  return naira(amount);
}

/** What a week change is measured from: "this week", "since the last close" or "since Fri 18 Dec". */
export function sinceText(from: string | null): string {
  if (from === null) return "this week";
  if (from === "last close") return "since the last close";
  const day = new Date(`${from}T12:00:00Z`);
  return `since ${day.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}`.replace(",", "");
}
