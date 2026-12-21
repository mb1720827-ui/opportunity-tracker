import { expect, it } from "vitest";
import { whyFailed } from "./format";

it("says why a source didn't load", () => {
  expect(whyFailed(Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" }))).toBe("timed out");
  expect(whyFailed(new TypeError("fetch failed", { cause: Object.assign(new Error("getaddrinfo ENOTFOUND punchng.com"), { code: "ENOTFOUND" }) }))).toBe("ENOTFOUND (fetch failed)");
  expect(whyFailed(new Error("HTTP 403"))).toBe("HTTP 403");
  expect(whyFailed("odd")).toBe("odd");
});
