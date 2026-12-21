import { expect, it } from "vitest";
import { adviceProblem, levelOf, priceAlert } from "./alerts";
import type { Effect, Item } from "./types";

const item = (over: Partial<Item>): Item => ({ id: "a", market: "ngx", ref: "ARADEL", symbol: "ARADEL", name: "Aradel Holdings", quantity: 10, cost: null, price: 90, change_pct: -10, priced_at: null, grp: null, cost_from_add: false, ...over });
const effect = (over: Partial<Effect>): Effect => ({ item_id: "a", direction: "down", size: "large", reason: "", ...over });

it("is high only for a large, reasonably sure effect on something held, in either direction", () => {
  const held = new Set(["a"]);
  expect(levelOf([effect({})], "medium", held)).toBe("high");
  expect(levelOf([effect({ direction: "up" })], "high", held)).toBe("high");
  expect(levelOf([effect({})], "low", held)).toBe("watch");
  expect(levelOf([effect({ size: "moderate" })], "high", held)).toBe("watch");
  expect(levelOf([effect({ size: "small" })], "high", held)).toBe("info");
  expect(levelOf([effect({})], "high", new Set())).toBe("watch");
  expect(levelOf([effect({ size: "moderate" })], "high", new Set())).toBe("info");
  expect(levelOf([effect({ size: "small" }), effect({})], "high", held)).toBe("high");
});

it("raises price alerts by market, and once per closing price", () => {
  const a = priceAlert(item({}), new Date("2026-12-18T15:00:00Z"));
  expect(a).toMatchObject({ kind: "price", level: "high", title: "Aradel Holdings fell 10.0%", effects: [{ item_id: "a", direction: "down" }] });
  // The same Friday move seen again on Sunday is the same alert.
  expect(priceAlert(item({}), new Date("2026-12-20T15:00:00Z"))?.dedupe_key).toBe(a?.dedupe_key);
  expect(priceAlert(item({ change_pct: 5.2 }), new Date())?.level).toBe("watch");
  expect(priceAlert(item({ change_pct: 4.9 }), new Date())).toBeNull();
  expect(priceAlert(item({ market: "crypto", change_pct: 7 }), new Date())).toBeNull();
  expect(priceAlert(item({ quantity: null, change_pct: 6 }), new Date())).toBeNull();
  expect(priceAlert(item({ quantity: null }), new Date())?.level).toBe("watch");
  expect(priceAlert(item({ change_pct: null }), new Date())).toBeNull();
});

it("refuses text that tells the owner what to do with their money", () => {
  for (const bad of ["You should sell before Friday.", "Consider buying more shares.", "Now is a good time to buy.", "Buy the dip.", "Investors should accumulate the stock.", "Take profits now.", "We recommend holding.", "It is worth adding to your position."])
    expect(adviceProblem(bad), bad).not.toBeNull();
  for (const fine of ["Foreign investors sold ₦12bn of shares.", "The company will buy back shares.", "Analysts rate it a buy.", "Higher rates make it costlier to buy a home.", "Aradel agreed to sell two oil blocks.", "Watch for the Q4 results."])
    expect(adviceProblem(fine), fine).toBeNull();
});

it("refuses the redesign's buy and sell lines, however they are worded", () => {
  for (const bad of [
    "Keep your bank stocks.",
    "Higher rates help. Move idle cash into a fixed deposit or T-bills for the higher rate.",
    "Don't sell in the panic.",
    "If the price steadies for 2–3 days, add 10–20% more.",
    "Sell about a quarter of your gold to lock in gains.",
    "Local refiners could gain. Consider a small extra position in NGX oil & gas names.",
    "Hold what you have; don't chase today's jump.",
    "Keep some savings in dollars or gold until results are clear.",
    "Trim oil stocks if you're in profit.",
    "What to do now: wait for it to steady before buying more.",
    "Smart money is moving into T-bills.",
    "The vote is close.\nWait for the result before moving savings.",
  ])
    expect(adviceProblem(bad), bad).not.toBeNull();
  for (const fine of [
    "Good news for your bank stocks: higher rates have lifted Nigerian bank profits before, and T-bill returns rise with them.",
    "Down 9% on one CEO's investigation, not on weaker sales. The next 2–3 days show whether the market treats it as a one-off.",
    "Gold is at a record in naira. It has tended to cool once nervous markets calm.",
    "Some Nigerians move savings out of naira during elections.",
    "The CBN kept its rate at 27.5%. Oil companies added 3% on Tuesday.",
    "Dangote plans to add more refining capacity. Keep in mind the plant is still ramping up.",
    "Hold-ups at Apapa port raise costs for importers.",
  ])
    expect(adviceProblem(fine), fine).toBeNull();
});
