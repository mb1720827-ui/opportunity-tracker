import { expect, it } from "vitest";
import { dotsForGroup } from "./dots";
import type { Alert } from "./types";

const alert = (over: Partial<Alert>): Alert => ({
  id: "x", kind: "news", level: "watch", title: "t", summary: "s", effects: [], horizon: null, confidence: "medium", confidence_reason: null, watch_for: [], sources: [], dedupe_key: "k", created_at: "2026-12-21T10:00:00Z", read_at: null, ...over,
});

it("gives a group one dot per effect on its shares, and none for price moves or other groups", () => {
  const dots = dotsForGroup(new Set(["g", "z"]), [
    alert({ level: "high", effects: [{ item_id: "g", direction: "up", size: "large", reason: "" }, { item_id: "z", direction: "up", size: "small", reason: "" }, { item_id: "a", direction: "down", size: "large", reason: "" }] }),
    alert({ kind: "price", effects: [{ item_id: "g", direction: "down", size: "large", reason: "" }] }),
  ]);
  expect(dots).toEqual([{ direction: "up", size: "large", high: true }, { direction: "up", size: "small", high: false }]);
});
