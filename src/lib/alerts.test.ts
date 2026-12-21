import { expect, it } from "vitest";
import { adviceProblem, levelOf, priceAlert } from "./alerts";
import type { Effect, Item } from "./types";

const item = (over: Partial<Item>): Item => ({ id: "a", market: "ngx", ref: "ARADEL", symbol: "ARADEL", name: "Aradel Holdings", quantity: 10, cost: null, price: 90, change_pct: -10, priced_at: null, ...over });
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
