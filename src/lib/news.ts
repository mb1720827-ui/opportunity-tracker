// Where the news comes from: general business feeds, plus a Google News search for each holding and topic.
import { whyFailed, type Failure } from "./format";
import { parseFeed } from "./rss";
import type { Item } from "./types";

// All checked on 2026-12-19. GDELT was dropped: it refused single requests with 429.
const FEEDS = [
  { name: "BusinessDay", url: "https://businessday.ng/feed/" },
  { name: "Nairametrics", url: "https://nairametrics.com/feed/" },
  { name: "Premium Times", url: "https://www.premiumtimesng.com/feed" },
  { name: "Punch", url: "https://punchng.com/feed/" },
  { name: "BBC Business", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
  { name: "CNBC", url: "https://www.cnbc.com/id/10001147/device/rss/rss.html" },
  { name: "Nikkei Asia", url: "https://asia.nikkei.com/rss/feed/nar" },
];

/** How far back to look, so a laptop that was off for a weekend catches up. */
export const LOOKBACK_DAYS = 3;
const PER_SOURCE = 20;

export interface Article {
  key: string;
  title: string;
  url: string;
  source: string;
  snippet: string;
  published_at: string;
}

const LEGAL = /[,\s]+(inc|incorporated|corp|corporation|plc|ltd|limited|co|company)\.?$/i;

export function newsQuery(item: Pick<Item, "market" | "symbol" | "name">): string {
  if (item.market === "topic") return item.name;
  let name = item.name;
  while (LEGAL.test(name)) name = name.replace(LEGAL, "");
  if (item.market === "crypto") return `"${name}" crypto`;
  if (item.market === "us") return `"${name}" stock`;
  return item.symbol.length >= 4 ? `"${name}" OR "${item.symbol}"` : `"${name}"`;
}

const searchUrl = (query: string) =>
  `https://news.google.com/rss/search?${new URLSearchParams({ q: `${query} when:${LOOKBACK_DAYS}d`, hl: "en-NG", gl: "NG", ceid: "NG:en" })}`;

/** The same headline from two places gives the same key. */
export const articleKey = (title: string) =>
  title.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim().slice(0, 200);

export async function collect(items: Item[], now = new Date(), fetcher: typeof fetch = fetch): Promise<{ articles: Article[]; failed: Failure[] }> {
  const sources = [...FEEDS, ...items.map((i) => ({ name: `News about ${i.symbol}`, url: searchUrl(newsQuery(i)) }))];
  const oldest = now.getTime() - LOOKBACK_DAYS * 86_400_000;
  const byKey = new Map<string, Article>();
  const failed: Failure[] = [];
  // Five at a time, so a long list of holdings doesn't hit Google with a burst.
  for (let i = 0; i < sources.length; i += 5) {
    await Promise.all(
      sources.slice(i, i + 5).map(async ({ name, url }) => {
        try {
          const res = await fetcher(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20_000) });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          let kept = 0;
          for (const h of parseFeed(await res.text(), name)) {
            if (kept >= PER_SOURCE) break;
            const key = articleKey(h.title);
            const published_at = h.published_at ?? now.toISOString();
            if (!key || new Date(published_at).getTime() < oldest) continue;
            kept++;
            // Prefer the copy with a summary: it gives Claude more to go on.
            if (!byKey.has(key) || (!byKey.get(key)!.snippet && h.snippet)) byKey.set(key, { ...h, key, published_at });
          }
        } catch (err) {
          failed.push({ name, reason: whyFailed(err) });
        }
      }),
    );
  }
  return { articles: [...byKey.values()], failed };
}
