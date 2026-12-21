import type { Market } from "./types";

/** "₦1,043.50", "$337.76", "$0.0421". Naira for NGX, dollars for everything else. */
export function money(amount: number, market: Market, digits?: number): string {
  const max = digits ?? (Math.abs(amount) < 1 ? 4 : 2);
  return `${amount < 0 ? "-" : ""}${market === "ngx" ? "₦" : "$"}${Math.abs(amount).toLocaleString("en-NG", { minimumFractionDigits: Math.min(max, 2), maximumFractionDigits: max })}`;
}

export const naira = (amount: number) => money(amount, "ngx", 0);
export const percent = (p: number) => `${p > 0 ? "+" : ""}${p.toFixed(1)}%`;

/** "just now", "12 min ago", "3 h ago", then a date in Lagos time. */
export function ago(iso: string, now = Date.now()): string {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
}
