import { expect, it } from "vitest";
import { buildPrompt, toAlerts, type StoryT } from "./analyse";
import type { Article } from "./news";
import type { Item } from "./types";

const item = (id: string, symbol: string, quantity: number | null): Item => ({ id, market: "ngx", ref: symbol, symbol, name: symbol, quantity, cost: 500, price: 1, change_pct: -1.25, priced_at: null, grp: null, cost_from_add: false });
const items = [item("a", "ARADEL", 4321), item("b", "MTNN", null)];
const article = (n: number): Article => ({ key: `story ${n}`, title: `Story ${n}`, url: `https://a.b/${n}`, source: "Punch", snippet: "", published_at: "2026-12-19T10:00:00Z" });
const articles = [article(1), article(2)];
const story = (over: Partial<StoryT> = {}): StoryT => ({
  title: "Oil output cut", summary: "Output fell.", effects: [{ item: 1, direction: "down", size: "large", reason: "Lower sales." }],
  horizon: "weeks", confidence: "medium", confidence_reason: "Two outlets.", watch_for: ["January output figures"], sources: [2], category: "oil", ...over,
});

it("turns a story into an alert with real items and links", () => {
  const { alerts, rejected } = toAlerts([story()], items, articles);
  expect(rejected).toEqual([]);
  expect(alerts[0]).toMatchObject({
    kind: "news", level: "high", category: "oil", effects: [{ item_id: "a", direction: "down" }],
    sources: [{ title: "Story 2", url: "https://a.b/2", source: "Punch" }], dedupe_key: "news:story 2",
  });
});

it("drops stories with no real source, no real item, or advice, and unknown numbers inside good ones", () => {
  const { alerts, rejected } = toAlerts(
    [
      story({ sources: [9] }),
      story({ effects: [{ item: 7, direction: "up", size: "large", reason: "x" }] }),
      story({ watch_for: ["You should sell before Friday"] }),
      story({ sources: [1, 1, 40], effects: [{ item: 2, direction: "up", size: "small", reason: "x" }, { item: 0, direction: "up", size: "small", reason: "x" }] }),
    ],
    items,
    articles,
  );
  expect(rejected).toHaveLength(3);
  expect(alerts).toHaveLength(1);
  expect(alerts[0].sources).toHaveLength(1);
  expect(alerts[0].effects).toHaveLength(1);
});

it("tells Claude what is held but never how much", () => {
  const text = buildPrompt("PROMPT", items, articles, ["Old alert"], new Date("2026-12-19T12:00:00Z"));
  expect(text).toContain("1. ARADEL (ARADEL), Nigerian share, held, -1.3% on its latest trading day");
  expect(text).toContain("2. MTNN (MTNN), Nigerian share, followed");
  expect(text).toContain("- Old alert");
  expect(text).toMatch(/Today is Saturday,? 19 December 2026\./);
  expect(text).not.toContain("4321");
  expect(text).not.toContain("500");
});
