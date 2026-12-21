import { expect, it } from "vitest";
import { BANKS, GROUP_ORDER, groupOf, groupTotals, planBanks, sharesFromNaira, weekAgoFrom } from "./holdings";
import type { Item } from "./types";

const item = (over: Partial<Item>): Item => ({ id: "1", market: "ngx", ref: "X", symbol: "X", name: "X", quantity: 10, cost: null, price: 100, change_pct: null, priced_at: null, grp: null, cost_from_add: false, ...over });

it("lists the twelve banks for quick add, Zenith first", () => {
  expect(BANKS.map((b) => b.ref)).toEqual(["ZENITHBANK", "GTCO", "ACCESSCORP", "UBA", "FIRSTHOLDCO", "STANBIC", "FIDELITYBK", "FCMB", "WEMABANK", "STERLINGNG", "ETI", "JAIZBANK"]);
});

it("puts each holding in a group by type", () => {
  expect(groupOf("ngx", "GTCO")).toBe("Bank stocks");
  expect(groupOf("ngx", "DANGCEM")).toBe("Cement & building");
  expect(groupOf("ngx", "ARADEL")).toBe("Oil & gas");
  expect(groupOf("ngx", "MTNN")).toBe("Telecoms");
  expect(groupOf("ngx", "XYZ")).toBe("Other NGX");
  expect(groupOf("us", "AAPL", "Technology")).toBe("US tech");
  expect(groupOf("us", "GOOGL", "Communication Services")).toBe("US tech");
  expect(groupOf("us", "KO", "Consumer Defensive")).toBe("US stocks");
  expect(groupOf("us", "SPY")).toBe("US stocks");
  expect(groupOf("crypto", "bitcoin")).toBe("Crypto");
  expect(groupOf("topic", "naira")).toBeNull();
});

it("turns a naira amount into whole shares at today's price", () => {
  expect(sharesFromNaira(200_000, 23.1)).toBe(8658);
  expect(sharesFromNaira(103, 103)).toBe(1);
  expect(sharesFromNaira(10, 23.1)).toBe(0);
});

it("adds holdings up by group, in the set order, with the week's change", () => {
  const weekAgo = new Map([["ngx:GTCO", 100], ["ngx:ZENITHBANK", 50], ["ngx:ARADEL", 1000]]);
  const groups = groupTotals(
    [
      item({ id: "a", ref: "ARADEL", grp: "Oil & gas", quantity: 1, price: 900 }),
      item({ id: "g", ref: "GTCO", grp: "Bank stocks", quantity: 10, price: 110 }),
      item({ id: "z", ref: "ZENITHBANK", grp: "Bank stocks", quantity: 2, price: 50 }),
      item({ id: "t", market: "topic", ref: "naira", quantity: null, price: null }),
      item({ id: "f", ref: "UBA", grp: "Bank stocks", quantity: null }), // followed, not held
    ],
    null,
    weekAgo,
  );
  expect(groups.map((g) => g.name)).toEqual(["Bank stocks", "Oil & gas"]);
  expect(groups[0].value).toBe(1200);
  expect(groups[0].week_value).toBe(1100);
  expect(groups[0].week_pct).toBeCloseTo(9.09, 2);
  expect(groups[0].items.map((i) => i.id)).toEqual(["g", "z"]);
  expect(groups[1].week_pct).toBeCloseTo(-10, 5);
  expect(GROUP_ORDER.indexOf("Bank stocks")).toBe(0);
});

it("gives no week change for a group when a holding has no close from a week ago", () => {
  const [banks] = groupTotals([item({ ref: "GTCO", grp: "Bank stocks" }), item({ id: "2", ref: "UBA", grp: "Bank stocks" })], null, new Map([["ngx:GTCO", 90]]));
  expect(banks.value).toBe(2000);
  expect(banks.week_pct).toBeNull();
  expect(banks.week_value).toBeNull();
});

it("values US shares and crypto in naira, and needs last week's dollar rate for their week change", () => {
  const us = item({ market: "us", ref: "AAPL", grp: "US tech", quantity: 2, price: 10 });
  const [withRate] = groupTotals([us], 1500, new Map([["us:AAPL", 10], ["fx", 1000]]));
  expect(withRate.value).toBe(30_000);
  expect(withRate.week_pct).toBeCloseTo(50, 5); // same dollar price, weaker naira
  const [noRate] = groupTotals([us], 1500, new Map([["us:AAPL", 10]]));
  expect(noRate.week_pct).toBeNull();
  expect(groupTotals([us], null, new Map())).toEqual([]); // can't be valued without a dollar rate
});

it("uses the type's group when a holding has none saved yet", () => {
  expect(groupTotals([item({ ref: "GTCO" })], null, new Map())[0].name).toBe("Bank stocks");
});

it("finds each holding's close from a week ago, and says when the history is shorter", () => {
  const days = (symbol: string, n: number) => Array.from({ length: n }, (_, i) => ({ symbol, day: `2026-12-${String(10 + i).padStart(2, "0")}`, close: 100 + i }));
  const gtco = item({ ref: "GTCO", price: 110, change_pct: 10 });
  const full = weekAgoFrom([...days("ngx:GTCO", 8), ...days("fx", 8)], [gtco]);
  expect(full.weekAgo.get("ngx:GTCO")).toBe(102);
  expect(full.weekAgo.get("fx")).toBe(102);
  expect(full.from).toBeNull();
  const short = weekAgoFrom(days("ngx:GTCO", 3), [gtco]);
  expect(short.weekAgo.get("ngx:GTCO")).toBe(100);
  expect(short.from).toBe("2026-12-10");
  const none = weekAgoFrom([], [gtco]); // nothing stored yet: measure from the last close
  expect(none.weekAgo.get("ngx:GTCO")).toBeCloseTo(100, 6);
  expect(none.from).toBe("last close");
});

it("plans a quick add of banks, all or nothing", () => {
  const prices = new Map([["ZENITHBANK", { name: "Zenith Bank Plc", price: 103 }], ["ACCESSCORP", { name: "Access Holdings Plc", price: 23.1 }]]);
  const plan = planBanks(
    [
      { ref: "ZENITHBANK", amount: "500", unit: "shares" },
      { ref: "ACCESSCORP", amount: "₦200,000", unit: "ngn" },
    ],
    prices,
    new Set(),
  );
  if ("error" in plan) throw new Error(plan.error);
  expect(plan.rows).toEqual([
    { market: "ngx", ref: "ZENITHBANK", symbol: "ZENITHBANK", name: "Zenith Bank Plc", quantity: 500, cost: null, cost_from_add: false, grp: "Bank stocks" },
    { market: "ngx", ref: "ACCESSCORP", symbol: "ACCESSCORP", name: "Access Holdings Plc", quantity: 8658, cost: 23.1, cost_from_add: true, grp: "Bank stocks" },
  ]);
});

it("refuses the whole quick add when one bank's row is wrong", () => {
  const prices = new Map([["ACCESSCORP", { name: "Access Holdings Plc", price: 23.1 }]]);
  const one = (row: { ref: string; amount: string; unit: "shares" | "ngn" }, held = new Set<string>()) => planBanks([{ ref: "GTCO", amount: "10", unit: "shares" }, row], prices, held);
  expect(one({ ref: "ACCESSCORP", amount: "10", unit: "ngn" })).toEqual({ error: "Access Holdings: ₦10 is less than one share (₦23.10)." });
  expect(one({ ref: "UBA", amount: "1000", unit: "ngn" })).toEqual({ error: "UBA has no price right now, so switch it to shares." });
  expect(one({ ref: "UBA", amount: "0", unit: "shares" })).toEqual({ error: "UBA: use a number above zero, such as 500 or 200,000." });
  expect(one({ ref: "UBA", amount: "lots", unit: "shares" })).toEqual({ error: "UBA: use a number above zero, such as 500 or 200,000." });
  expect(one({ ref: "UBA", amount: "5", unit: "shares" }, new Set(["UBA"]))).toEqual({ error: "UBA is already on your list." });
  expect(one({ ref: "MTNN", amount: "5", unit: "shares" })).toEqual({ error: "Pick banks from the list." });
  expect(planBanks([], prices, new Set())).toEqual({ error: "Tap at least one bank." });
  expect(planBanks([{ ref: "GTCO", amount: "1", unit: "shares" }, { ref: "GTCO", amount: "2", unit: "shares" }], prices, new Set())).toEqual({ error: "GTCO is in the list twice." });
});
