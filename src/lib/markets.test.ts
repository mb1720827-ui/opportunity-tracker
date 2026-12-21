import { expect, it } from "vitest";
import { asiWeek, nairaStrength, goldCloses, goldPerGramNgn, parseAsi, streak, weekBase, weekChange } from "./markets";

const ASI_HTML = `<table style=margin-top:.125em><thead class=c><tr><th style=width:33%>ASI Index<th>Year-to-Date<th style=width:33% title="Market Capitalization">Market Cap.<tbody class=c><tr><td>225,814.93 <span class=lo>(-623.12)</span><td class=hi>+70,201.90 (45.11%)<td>NGN 219.87Tr</table>`;

it("reads the All-Share index and today's change from the NGX page", () => {
  const asi = parseAsi(ASI_HTML);
  expect(asi?.value).toBe(225814.93);
  expect(asi?.change_pct).toBeCloseTo((-623.12 / (225814.93 + 623.12)) * 100, 6);
  expect(parseAsi("<p>No table today</p>")).toBeNull();
});

it("prices gold per gram in naira from dollars per troy ounce", () => {
  expect(goldPerGramNgn(31.1035, 1000)).toBeCloseTo(1000, 6);
});

it("lines gold up with the dollar rate of the same day, or the latest one before it", () => {
  const gold = new Map([["2026-12-14", 31.1035], ["2026-12-15", 62.207], ["2026-12-16", 31.1035]]);
  const fx = new Map([["2026-12-14", 1000], ["2026-12-16", 1500]]);
  expect(goldCloses(gold, fx).map((n) => Math.round(n))).toEqual([1000, 2000, 1500]);
  expect(goldCloses(new Map([["2026-12-13", 31.1035]]), fx)).toEqual([]); // no dollar rate yet that day
});

it("compares the latest close with the one 5 trading days earlier", () => {
  expect(weekChange([100, 1, 1, 1, 1, 110])).toBeCloseTo(10, 6);
  expect(weekChange([5, 100, 1, 1, 1, 1, 90])).toBeCloseTo(-10, 6);
  expect(weekChange([1, 2])).toBeNull();
});

it("counts weeks running in the same direction", () => {
  const rising = Array.from({ length: 11 }, (_, i) => 100 + i);
  expect(streak(rising)).toBe(2);
  expect(streak(rising.map((n) => -n))).toBe(-2);
  expect(streak([1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 2])).toBe(1); // down then up: the run is one week
  expect(streak([1, 2, 3])).toBe(0);
});

it("finds the close to measure the week from, and says when it is less than a week back", () => {
  const days = (n: number) => Array.from({ length: n }, (_, i) => ({ day: `2026-12-${String(10 + i).padStart(2, "0")}`, close: 100 + i }));
  expect(weekBase(days(8))).toEqual({ close: 102, day: "2026-12-12", full: true });
  expect(weekBase(days(3))).toEqual({ close: 100, day: "2026-12-10", full: false });
  expect(weekBase(days(1))).toBeNull();
});

it("measures the All-Share's week from the closes the worker stored", () => {
  const today = { key: "asi" as const, label: "NGX All-Share", unit: "pts" as const, value: 110, week_pct: -0.5, week_from: "last close", streak: 0 };
  const days = (n: number) => Array.from({ length: n }, (_, i) => ({ day: `2026-12-${String(10 + i).padStart(2, "0")}`, close: 100 + i }));
  expect(asiWeek(today, days(1))).toEqual(today); // only today: keeps today's change
  const short = asiWeek(today, days(3));
  expect(short).toMatchObject({ week_from: "2026-12-10", streak: 0 });
  expect(short.week_pct).toBeCloseTo(10, 6);
  const full = asiWeek(today, days(11));
  expect(full.week_from).toBeNull();
  expect(full.week_pct).toBeCloseTo((110 / 105 - 1) * 100, 6);
  expect(full.streak).toBe(2);
});

it("turns a naira-per-dollar change into how much the naira itself gained or lost", () => {
  expect(nairaStrength(25)).toBeCloseTo(-20, 6); // ₦1,000 → ₦1,250 per dollar: the naira lost a fifth
  expect(nairaStrength(-20)).toBeCloseTo(25, 6);
});
