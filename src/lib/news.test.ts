import { expect, it } from "vitest";
import { articleKey, collect, newsQuery } from "./news";
import type { Item } from "./types";

const item = (over: Partial<Item>): Item => ({ id: "1", market: "ngx", ref: "X", symbol: "X", name: "X", quantity: 1, cost: null, price: null, change_pct: null, priced_at: null, grp: null, cost_from_add: false, ...over });

it("searches by the name people write, not the registered one", () => {
  expect(newsQuery(item({ symbol: "GTCO", name: "Guaranty Trust Holding Company" }))).toBe('"Guaranty Trust Holding" OR "GTCO"');
  expect(newsQuery(item({ symbol: "ZENITHBANK", name: "Zenith Bank Plc" }))).toBe('"Zenith Bank" OR "ZENITHBANK"');
  // Short tickers such as NB match far too much.
  expect(newsQuery(item({ symbol: "NB", name: "Nigerian Breweries" }))).toBe('"Nigerian Breweries"');
  expect(newsQuery(item({ market: "us", symbol: "AAPL", name: "Apple Inc." }))).toBe('"Apple" stock');
  expect(newsQuery(item({ market: "crypto", symbol: "BTC", name: "Bitcoin" }))).toBe('"Bitcoin" crypto');
  expect(newsQuery(item({ market: "topic", symbol: "CBN interest rate", name: "CBN interest rate" }))).toBe("CBN interest rate");
});

it("treats the same headline from two places as one", () => {
  expect(articleKey("Naira gains, again!")).toBe(articleKey("naira gains again"));
  expect(articleKey("Ọjà dúró")).not.toBe("");
});

it("keeps fresh headlines once each, and one broken source doesn't stop the rest", async () => {
  const now = new Date("2026-12-19T22:00:00Z");
  const rss = (title: string, date: string) => `<item><title>${title}</title><link>https://a.b/${encodeURIComponent(title)}</link><pubDate>${date}</pubDate></item>`;
  const fetcher = (async (input: string) => {
    if (input.includes("punchng")) throw new Error("down");
    if (input.includes("news.google")) return new Response(rss("Same story", "Sat, 19 Dec 2026 10:00:00 GMT"));
    return new Response(rss("Same story!", "Sat, 19 Dec 2026 10:00:00 GMT") + rss("Old story", "Mon, 07 Dec 2026 10:00:00 GMT") + rss("No date", ""));
  }) as typeof fetch;
  const { articles, failed } = await collect([item({ name: "Dangote Cement" })], now, fetcher);
  expect(articles.map((a) => a.key).sort()).toEqual(["no date", "same story"]);
  expect(articles.find((a) => a.key === "no date")?.published_at).toBe(now.toISOString());
  expect(failed).toEqual([{ name: "Punch", reason: "down" }]);
});
