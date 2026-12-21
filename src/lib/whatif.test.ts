import { expect, it } from "vitest";
import type { Item, MarketRow } from "./types";
import { buildDigestPrompt, buildWhatIfPrompt, cleanNotes, toScenario, weekText, type ScenarioDraftT } from "./whatif";

const item = (id: string, symbol: string, quantity: number | null, over: Partial<Item> = {}): Item => ({
  id, market: "ngx", ref: symbol, symbol, name: symbol, quantity, cost: 777, price: 1, change_pct: null, priced_at: null, grp: "Bank stocks", cost_from_add: false, ...over,
});
const items = [item("g", "GTCO", 4321), item("a", "ARADEL", null, { grp: "Oil & gas" }), item("t", "naira", null, { market: "topic", grp: null })];

const draft = (over: Partial<ScenarioDraftT> = {}): ScenarioDraftT => ({
  title: "CBN rate decision",
  when: "Tue 23 Dec",
  summary: "The CBN meets to set its benchmark rate.",
  confidence: "medium",
  outcomes: [
    { label: "Rate raised", summary: "Borrowing costs rise.", effects: [{ item: 1, direction: "up", size: "large", why: "Banks earn more on loans." }, { item: 9, direction: "down", size: "small", why: "x" }], basis: "The 2024 hikes lifted bank profits." },
    { label: "Rate held", summary: "Little changes.", effects: [{ item: 3, direction: "down", size: "small", why: "A topic can't gain or lose." }], basis: "Holds rarely move the market." },
  ],
  sources: [{ title: "CBN calendar", url: "https://cbn.gov.ng/x" }, { title: "Bad", url: "javascript:alert(1)" }],
  ...over,
});

it("keeps only effects on real holdings and only web links", () => {
  const result = toScenario(draft(), items);
  if ("error" in result) throw new Error(result.error);
  expect(result.value.outcomes?.[0].effects).toEqual([{ item_id: "g", direction: "up", size: "large", why: "Banks earn more on loans." }]);
  expect(result.value.outcomes?.[1].effects).toEqual([]); // the topic is not a holding
  expect(result.value.sources).toEqual([{ title: "CBN calendar", url: "https://cbn.gov.ng/x" }]);
  expect(result.value).toMatchObject({ title: "CBN rate decision", when_text: "Tue 23 Dec", confidence: "medium" });
});

it("refuses a scenario that reads as advice anywhere in it", () => {
  const d = draft();
  d.outcomes[1].summary = "Keep your bank stocks until the vote.";
  expect(toScenario(d, items)).toEqual({ error: "The answer drifted into advice. Ask it another way." });
});

it("asks about holdings by name and group, never by amount", () => {
  const prompt = buildWhatIfPrompt("RULES", items, "What if the naira hits 2,000 to the dollar?", new Date("2026-12-21T12:00:00Z"));
  expect(prompt).toContain("RULES");
  expect(prompt).toContain("1. GTCO (GTCO), Bank stocks, held");
  expect(prompt).toContain("2. ARADEL (ARADEL), Oil & gas, followed");
  expect(prompt).toContain("What if the naira hits 2,000 to the dollar?");
  expect(prompt).toMatch(/Today is Monday,? 21 December 2026./);
  expect(prompt).not.toMatch(/4321|777/);
});

it("gives the daily run the week's markets and stories", () => {
  const rows: MarketRow[] = [{ key: "brent", label: "Brent crude", unit: "usd", value: 88.3, week_pct: 3.77, week_from: null, streak: 2 }];
  const prompt = buildDigestPrompt("RULES", items, rows, ["CBN raises rate"], new Date("2026-12-21T12:00:00Z"));
  expect(prompt).toContain("brent: Brent crude $88.30, +3.8% this week, up 2 weeks running");
  expect(prompt).toContain("- CBN raises rate");
  expect(prompt).not.toMatch(/4321|777/);
});

it("drops market notes that read as advice", () => {
  expect(cleanNotes({ brent: "Oil stocks may lag as supply grows.", gold: "Sell a quarter of your gold.", naira: "  " })).toEqual({ brent: "Oil stocks may lag as supply grows." });
});

it("says which way the naira moved, since a higher naira-per-dollar figure means a weaker naira", () => {
  const naira = (week_pct: number): MarketRow => ({ key: "naira", label: "Naira per dollar", unit: "ngn", value: 1394.4, week_pct, week_from: null, streak: 0 });
  expect(weekText(naira(1.94))).toBe("+1.9% this week (naira weaker)");
  expect(weekText(naira(-0.5))).toBe("-0.5% this week (naira stronger)");
});
