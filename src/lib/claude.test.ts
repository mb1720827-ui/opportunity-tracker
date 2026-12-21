import { expect, it } from "vitest";
import { freeEnv, isUsageLimit, withFallback } from "./claude";

it("recognises a Claude limit, and nothing else", () => {
  for (const m of ["You've hit your limit · resets 3am", "Claude AI usage limit reached|1797", "You've reached your weekly limit", "rate_limit_error", "API Error: 429"]) expect(isUsageLimit(m), m).toBe(true);
  for (const m of ["Claude Code exited with 1: not logged in", "fetch failed"]) expect(isUsageLimit(m), m).toBe(false);
});

const GATEWAY = { ANTHROPIC_BASE_URL: "http://127.0.0.1:31415", ANTHROPIC_AUTH_TOKEN: "k" };

it("reads the free models' settings only when the gateway address and key are both there", () => {
  expect(freeEnv(JSON.stringify({ env: { ...GATEWAY, ANTHROPIC_MODEL: "x", N: 1 } }))).toEqual({ ...GATEWAY, ANTHROPIC_MODEL: "x" });
  expect(freeEnv(JSON.stringify({ env: { CLAUDE_CODE_AUTO_MODE_SERVER: "0" } }))).toBeNull();
  expect(freeEnv("not json")).toBeNull();
});

it("uses the free models only when Claude's limit is reached", async () => {
  const limit = new Error("Claude Code: You've hit your limit · resets 7pm");
  const calls: unknown[] = [];
  const attempt = (claude: () => unknown, free: () => unknown) => async (env?: Record<string, string>) => {
    calls.push(env);
    return env ? free() : claude();
  };
  await expect(withFallback(attempt(() => "claude", () => "free"), () => GATEWAY)).resolves.toEqual({ value: "claude", free: false });
  await expect(withFallback(attempt(() => { throw limit; }, () => "free"), () => GATEWAY)).resolves.toEqual({ value: "free", free: true });
  expect(calls.at(-1)).toEqual(GATEWAY);
  // Any other failure is not a reason to send your data elsewhere.
  await expect(withFallback(attempt(() => { throw new Error("bad JSON"); }, () => "free"), () => GATEWAY)).rejects.toThrow("bad JSON");
  await expect(withFallback(attempt(() => { throw limit; }, () => "free"), () => null)).rejects.toThrow(/usage limit is reached, and the free models aren't set up/);
  await expect(withFallback(attempt(() => { throw limit; }, () => { throw new Error("ECONNREFUSED"); }), () => GATEWAY)).rejects.toThrow(/free models failed too: Error: ECONNREFUSED/);
});
