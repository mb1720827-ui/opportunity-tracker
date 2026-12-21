import { expect, it } from "vitest";
import { nairaShort, sinceText, whyFailed } from "./format";

it("says why a source didn't load", () => {
  expect(whyFailed(Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" }))).toBe("timed out");
  expect(whyFailed(new TypeError("fetch failed", { cause: Object.assign(new Error("getaddrinfo ENOTFOUND punchng.com"), { code: "ENOTFOUND" }) }))).toBe("ENOTFOUND (fetch failed)");
  expect(whyFailed(new Error("HTTP 403"))).toBe("HTTP 403");
  expect(whyFailed("odd")).toBe("odd");
});

it("shortens big naira amounts for tight rows", () => {
  expect(nairaShort(4_213_000)).toBe("₦4.21m");
  expect(nairaShort(1_900_000)).toBe("₦1.9m");
  expect(nairaShort(850_400)).toBe("₦850k");
  expect(nairaShort(12_340)).toBe("₦12,340");
  expect(nairaShort(2_500_000_000)).toBe("₦2.5bn");
});

it("says what a week change is measured from", () => {
  expect(sinceText(null)).toBe("this week");
  expect(sinceText("last close")).toBe("since the last close");
  expect(sinceText("2026-12-18")).toBe("since Fri 18 Dec");
});
