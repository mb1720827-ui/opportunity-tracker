import { expect, it } from "vitest";
import { parseNgx, portfolio } from "./prices";
import type { Item } from "./types";

it("reads the NGX table, including names with entities and commas in prices", () => {
  const html = `<tr><td><a href=https://afx.kwayisi.org/ngx/aradel.html title="Aradel Holdings">ARADEL</a><td><a href=https://afx.kwayisi.org/ngx/aradel.html title="Aradel Holdings">Aradel Holdings</a><td>374,177<td>1,043.50<td>-115.90
    <tr><td><a href=x title="A &amp; B">AANDB</a><td><a href=x title="A &amp; B">A &amp; B</a><td><td>6.75<td>+0.00
    <tr><td><a href=x title="No trades">NOPE</a><td><a href=x title="No trades">No trades</a><td><td>2.00<td>`;
  const rows = parseNgx(html);
  expect(rows.get("ARADEL")).toEqual({ name: "Aradel Holdings", price: 1043.5, change_pct: expect.closeTo(-9.997, 2) });
  expect(rows.get("AANDB")).toEqual({ name: "A & B", price: 6.75, change_pct: 0 });
  expect(rows.get("NOPE")).toEqual({ name: "No trades", price: 2, change_pct: null });
});

const item = (over: Partial<Item>): Item => ({ id: "1", market: "ngx", ref: "X", symbol: "X", name: "X", quantity: null, cost: null, price: null, change_pct: null, priced_at: null, grp: null, cost_from_add: false, ...over });

it("adds holdings up in naira", () => {
  const p = portfolio(
    [
      item({ quantity: 100, price: 110, change_pct: 10, cost: 100 }), // ₦11,000; was ₦10,000 yesterday
      item({ market: "us", quantity: 2, price: 50, change_pct: 0, cost: 60 }), // $100
      item({ market: "topic" }),
      item({ price: 5 }), // followed, not held
    ],
    1400,
  );
  expect(p.value).toBeCloseTo(151_000);
  expect(p.today).toBeCloseTo(1000);
  expect(p.gain).toBeCloseTo(1000 - 28_000);
  expect(p.missing).toBe(0);
});

it("says what is missing instead of counting it as zero", () => {
  const p = portfolio([item({ quantity: 1 }), item({ market: "us", quantity: 1, price: 10 }), item({ quantity: 2, price: 5 })], null);
  expect(p).toMatchObject({ value: 10, today: 0, gain: null, missing: 2 });
});
