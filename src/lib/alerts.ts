// The rules that decide what counts as an alert. Claude drafts the analysis; it never sets the level.
import type { Confidence, Effect, Item, Level, NewAlert } from "./types";
import { money } from "./format";

const RANK: Record<Level, number> = { info: 0, watch: 1, high: 2 };

/** High (sent to your phone) needs a large effect on something you hold, with at least medium confidence. */
export function levelOf(effects: Effect[], confidence: Confidence, held: Set<string>): Level {
  return effects
    .map((e): Level => {
      const sure = confidence !== "low";
      if (held.has(e.item_id)) return e.size === "large" && sure ? "high" : e.size === "small" ? "info" : "watch";
      return e.size === "large" && sure ? "watch" : "info";
    })
    .reduce<Level>((worst, l) => (RANK[l] > RANK[worst] ? l : worst), "info");
}

// Daily moves in % that raise an alert. NGX limits a share to about 10% a day, so 9.5 is close to the most it can move.
const MOVES = { ngx: [5, 9.5], us: [5, 10], crypto: [8, 15] } as const;

export function priceAlert(item: Item, now: Date): NewAlert | null {
  if (item.market === "topic" || item.price === null || item.change_pct === null) return null;
  const [notable, big] = MOVES[item.market];
  const move = Math.abs(item.change_pct);
  if (move < (item.quantity ? notable : big)) return null;
  const direction = item.change_pct > 0 ? "up" : "down";
  const before = item.price / (1 + item.change_pct / 100);
  // Keyed by the last close, which doesn't change over a weekend or holiday. Crypto has no close, so it uses the date.
  // shortcut: a share that returns to exactly the same close and moves again isn't alerted twice; add the trading date if a source provides it.
  const session = item.market === "crypto" ? now.toISOString().slice(0, 10) : before.toPrecision(6);
  return {
    kind: "price",
    level: item.quantity && move >= big ? "high" : "watch",
    title: `${item.name} ${direction === "up" ? "rose" : "fell"} ${move.toFixed(1)}%`,
    summary: `Now ${money(item.price, item.market)}, from ${money(before, item.market)} ${item.market === "crypto" ? "24 hours ago" : "at the last close"}.`,
    effects: [{ item_id: item.id, direction, size: move >= big ? "large" : "moderate", reason: "" }],
    horizon: null,
    confidence: null,
    confidence_reason: null,
    watch_for: [],
    sources: [],
    dedupe_key: `price:${item.market}:${item.ref}:${session}:${direction}`,
  };
}

// Only SEC-registered advisers may give investment advice in Nigeria, and a headline reader shouldn't anyway.
const TRADE = "(?:buy|sell|short|hold|accumulate|exit|trim|dump|add(?:ing)? to|buying|selling|holding|shorting|accumulating|exiting|trimming)";
const ADVICE = [
  new RegExp(`\\b(?:you|investors|holders|shareholders|traders)\\s+(?:should|must|may want to|might want to|could consider|ought to)\\s+(?:consider\\s+)?${TRADE}\\b`, "i"),
  new RegExp(`\\b(?:we|i)\\s+(?:recommend|suggest|advise)\\b`, "i"),
  new RegExp(`\\b(?:consider|worth)\\s+${TRADE}\\b`, "i"),
  new RegExp(`\\b(?:good|great|right|best|bad) time to\\s+${TRADE}\\b`, "i"),
  /\bbuy the dip\b|\btake (?:your )?profits?\b(?! warning)|\byour position\b|\bprice target\b/i,
  /(?:^|[.!?]\s+)(?:buy|sell|accumulate|short|dump)\s+(?:now|it|this|the stock|the shares|shares|more|before|while)\b/i,
  // An order at the start of a sentence or clause ("Keep your bank stocks.", "If it steadies, add 10% more.").
  /(?:^|[.!?;:]\s+|,\s+(?:then\s+)?)(?:keep(?!\s+(?:in mind|an eye|watch|track))|hold|sell|buy|trim|add|move|switch|rotate|wait|avoid|lock in|don['’]?t\s+(?:sell|buy|chase|panic|rush))\s/im,
  /\block in (?:gains|profits?|the gains?|your)\b|\bsmart money\b|\bwhat to do\b|\bif you(?:['’]re| are) in profit\b/i,
  /\b(?:extra|bigger|larger|small|smaller) (?:position|stake)\b/i,
];

/** The advice-like phrase in `text`, or null. */
export function adviceProblem(text: string): string | null {
  for (const pattern of ADVICE) {
    const hit = text.match(pattern);
    if (hit) return hit[0].trim();
  }
  return null;
}
