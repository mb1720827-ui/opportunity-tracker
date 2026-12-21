import { expect, it } from "vitest";
import { newsStatus } from "./status";
import type { State } from "./types";

const now = new Date("2026-12-19T12:00:00Z").getTime();
const at = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const state = (over: Partial<State>): State => ({ usd_ngn: null, fx_at: null, news_at: at(12), worker_at: at(1), requested_at: null, error: null, ...over });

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
