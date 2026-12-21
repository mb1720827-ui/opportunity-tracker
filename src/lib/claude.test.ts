import { expect, it } from "vitest";
import { isUsageLimit } from "./claude";

it("recognises a Claude limit, and nothing else", () => {
  for (const m of ["You've hit your limit · resets 3am", "Claude AI usage limit reached|1797", "You've reached your weekly limit", "rate_limit_error", "API Error: 429"]) expect(isUsageLimit(m), m).toBe(true);
  for (const m of ["Claude Code exited with 1: not logged in", "fetch failed"]) expect(isUsageLimit(m), m).toBe(false);
});
