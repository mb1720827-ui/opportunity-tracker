// The open page's stories: one shared set for every visitor, drafted by Google's Gemini. It never uses the owner's
// Claude plan or the database, and only public headlines are sent.
import { z } from "zod";
import { buildPrompt, Story, toAlerts } from "./analyse";
import { articleKey, collect } from "./news";
import type { Alert, Item, Market } from "./types";

// Tried in order. Flash-Lite answers in time for one page refresh and has the higher free limit.
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
const HEADLINES = 120;

const item = (market: Market, symbol: string, name: string): Item => ({
  id: symbol, market, ref: symbol, symbol, name, quantity: null, cost: null, price: null, change_pct: null, priced_at: null, grp: null, cost_from_add: false,
});

/** What visitors can pick from. */
export const OPEN_ITEMS: Item[] = [
  item("ngx", "GTCO", "Guaranty Trust Holding Company"),
  item("ngx", "ZENITHBANK", "Zenith Bank"),
  item("ngx", "ACCESSCORP", "Access Holdings"),
  item("ngx", "UBA", "United Bank for Africa"),
  item("ngx", "DANGCEM", "Dangote Cement"),
  item("ngx", "MTNN", "MTN Nigeria"),
  item("ngx", "SEPLAT", "Seplat Energy"),
  item("ngx", "ARADEL", "Aradel Holdings"),
  item("us", "NVDA", "Nvidia"),
  item("us", "AAPL", "Apple"),
  item("crypto", "BTC", "Bitcoin"),
  item("crypto", "ETH", "Ethereum"),
  item("topic", "Naira", "naira exchange rate"),
  item("topic", "Oil", "Brent crude oil price"),
  item("topic", "Interest rates", "CBN interest rate"),
];

const OPEN_RULES = `
This time you write for a public page, not for one person. Many readers see the same stories, and each follows different
items. So never write "you", "your" or "what you hold": name the item instead ("Good news for Seplat: ..."). You can't
search the web here. If the headlines alone don't confirm something, set confidence to low.`;

/** Collects the news and has Gemini pick the stories. Throws when it can't, so the last good page stays up. */
export async function openStories(instructions: string, key: string): Promise<Alert[]> {
  const quick: typeof fetch = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(6_000) });
  const { articles } = await collect(OPEN_ITEMS, new Date(), quick);
  if (!articles.length) throw new Error("No news source loaded");
  const batch = articles.sort((a, b) => b.published_at.localeCompare(a.published_at)).slice(0, HEADLINES);
  const drafts = await askGemini(buildPrompt(instructions + OPEN_RULES, OPEN_ITEMS, batch, [], new Date()), key);
  // One badly formed story shouldn't lose the others.
  const { alerts } = toAlerts(drafts.flatMap((d) => Story.safeParse(d).data ?? []), OPEN_ITEMS, batch);
  return alerts.map((a) => {
    const id = a.dedupe_key.slice("news:".length);
    const published = batch.find((x) => articleKey(x.title) === id)?.published_at ?? new Date().toISOString();
    return { ...a, id, created_at: published, read_at: published };
  });
}

const Reply = z.object({
  status: z.string(),
  steps: z.array(z.object({ type: z.string(), content: z.array(z.object({ text: z.string().optional() })).optional() })),
});

async function askGemini(prompt: string, key: string): Promise<unknown[]> {
  let status = 0;
  for (const model of MODELS) {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json", "Api-Revision": "2026-05-20" },
      body: JSON.stringify({
        model,
        store: false,
        input: [{ type: "text", text: prompt }],
        response_format: { type: "text", mime_type: "application/json", schema: z.toJSONSchema(z.object({ stories: z.array(Story) }), { target: "draft-7" }) },
      }),
      signal: AbortSignal.timeout(25_000),
    });
    status = res.status;
    if (status === 429 || status === 503) continue; // over its limit or overloaded: the next model may not be
    if (!res.ok) throw new Error(`Gemini returned ${status}: ${(await res.text()).slice(0, 300)}`);
    const reply = Reply.parse(await res.json());
    if (reply.status !== "completed") throw new Error(`Gemini stopped with status ${reply.status}`);
    const text = reply.steps.filter((s) => s.type === "model_output").flatMap((s) => s.content ?? []).map((c) => c.text ?? "").join("");
    return z.object({ stories: z.array(z.unknown()) }).parse(JSON.parse(text)).stories;
  }
  throw new Error(`Gemini returned ${status}`);
}
