import { expect, it } from "vitest";
import { digestDue, lagosDay, lagosDayStart, newsStatus } from "./status";
import type { State } from "./types";

const now = new Date("2026-12-19T12:00:00Z").getTime();
const at = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const state = (over: Partial<State>): State => ({ usd_ngn: null, fx_at: null, news_at: at(12), worker_at: at(1), requested_at: null, error: null, markets: null, markets_at: null, week_line: null, week_notes: null, digest_at: null, ...over });

it("says when the news was checked, and never hides that the laptop is off", () => {
  expect(newsStatus(state({}), now)).toEqual({ text: "News checked 12 min ago.", checking: false });
  expect(newsStatus(state({ worker_at: at(60) }), now).text).toContain("laptop is off");
  expect(newsStatus(null, now).text).toContain("hasn't run yet");
});

it("shows a check in progress only while the laptop can do it", () => {
  expect(newsStatus(state({ requested_at: at(1) }), now).checking).toBe(true);
  expect(newsStatus(state({ requested_at: at(1), worker_at: at(60) }), now).checking).toBe(false);
  // The worker can't report in while Claude is reading, which takes a few minutes.
  expect(newsStatus(state({ requested_at: at(8), worker_at: at(7) }), now).checking).toBe(true);
  expect(newsStatus(state({ requested_at: at(20) }), now).checking).toBe(false);
});

it("passes on problems", () => {
  expect(newsStatus(state({ error: "Punch didn't load." }), now).text).toBe("News checked 12 min ago. Punch didn't load.");
});

it("knows the day in Lagos, and when the daily run is due", () => {
  expect(lagosDay(new Date("2026-12-21T23:30:00Z"))).toBe("2026-12-22"); // 00:30 in Lagos
  const at = (iso: string) => new Date(iso);
  expect(digestDue(null, at("2026-12-21T06:30:00Z"))).toBe(true); // 07:30 in Lagos, never run
  expect(digestDue(null, at("2026-12-21T05:30:00Z"))).toBe(false); // 06:30 in Lagos: too early
  expect(digestDue("2026-12-21T06:10:00Z", at("2026-12-21T15:00:00Z"))).toBe(false); // already ran today
  expect(digestDue("2026-12-20T06:10:00Z", at("2026-12-21T15:00:00Z"))).toBe(true);
});

it("finds when today began in Lagos, for counting today's questions", () => {
  expect(lagosDayStart(new Date("2026-12-21T23:30:00Z")).toISOString()).toBe("2026-12-21T23:00:00.000Z"); // 00:30 on the 22nd in Lagos
  expect(lagosDayStart(new Date("2026-12-21T12:00:00Z")).toISOString()).toBe("2026-12-20T23:00:00.000Z");
});
