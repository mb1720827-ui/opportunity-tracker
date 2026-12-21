export const input =
  "w-full rounded-lg border border-field bg-white px-3 py-2.5 text-base text-ink placeholder:text-muted focus:border-cloth focus:outline-2 focus:outline-cloth";
export const primaryButton = "rounded-lg bg-cloth px-4 py-2.5 font-semibold text-white hover:bg-cloth-deep disabled:opacity-60";
export const quietButton = "rounded-lg bg-wash px-4 py-2.5 font-semibold text-ink hover:bg-rule disabled:opacity-60";
export const clothButton = "rounded-lg border border-thread px-4 py-2.5 font-semibold text-white hover:bg-cloth-deep disabled:opacity-60";
export const DISCLAIMER = "For learning only, not investment advice. This app is not registered with SEC Nigeria as an investment adviser. Check the sources and decide for yourself.";
export const CATEGORY = { central_bank: "Central bank", oil: "Oil", abroad: "Abroad", companies: "Companies", economy: "Economy" } as const;
export const MARKET_SHORT = { asi: "NGX", gold: "Gold", brent: "Oil", naira: "Naira", nasdaq: "US tech", btc: "Bitcoin" } as const;
/** Colour for a change in percent. What shows as 0.0% is neither up nor down. */
export const tone = (pct: number) => (Math.round(pct * 10) > 0 ? "text-up" : Math.round(pct * 10) < 0 ? "text-down" : "text-muted");
export const link = "font-semibold text-cloth underline underline-offset-4";
