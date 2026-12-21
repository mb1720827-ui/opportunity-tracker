// What if: the daily run (week line, market notes, the app's picks) and the owner's own questions. Claude drafts;
// these checks decide what is kept.
import { z } from "zod";
import { adviceProblem } from "./alerts";
import { percent, sinceText } from "./format";
import type { Item, MarketKey, MarketRow, Scenario } from "./types";

const OutcomeDraft = z.object({
  label: z.string().min(2).max(60),
  summary: z.string().min(5).max(300),
  effects: z.array(z.object({ item: z.number().int(), direction: z.enum(["up", "down"]), size: z.enum(["small", "moderate", "large"]), why: z.string().max(200) })).max(8),
  basis: z.string().max(400),
});

/** Questions the owner may ask in one Lagos day. */
export const QUESTIONS_PER_DAY = 10;

export const ScenarioDraft = z.object({
  title: z.string().min(5).max(100),
  when: z.string().max(40),
  summary: z.string().min(10).max(300),
  confidence: z.enum(["low", "medium", "high"]),
  outcomes: z.array(OutcomeDraft).length(2),
  sources: z.array(z.object({ title: z.string().max(200), url: z.string().max(500) })).max(6),
});
export type ScenarioDraftT = z.infer<typeof ScenarioDraft>;

const KEYS: MarketKey[] = ["asi", "gold", "brent", "naira", "nasdaq", "btc"];
export const Digest = z.object({
  week_line: z.string().min(10).max(160),
  notes: z.object(Object.fromEntries(KEYS.map((k) => [k, z.string().max(160).optional()])) as Record<MarketKey, z.ZodOptional<z.ZodString>>),
  picks: z.array(ScenarioDraft).max(3),
});
export type DigestT = z.infer<typeof Digest>;

const today = (now: Date) => `Today is ${now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" })}.`;

/** Holdings by number, name and group. Amounts stay out: Claude only needs to know what is held. */
function holdings(items: Item[]): string {
  return `What they hold or follow:\n${items
    .map((i, n) => (i.market === "topic" ? `${n + 1}. ${i.name}, topic` : `${n + 1}. ${i.name} (${i.symbol}), ${i.grp ?? "no group"}, ${i.quantity ? "held" : "followed"}`))
    .join("\n")}`;
}

export function buildWhatIfPrompt(instructions: string, items: Item[], question: string, now: Date): string {
  return [instructions.trim(), "Task: answer their own what-if question as one scenario.", today(now), holdings(items), `Their question: ${question}`].join("\n\n");
}

export const VALUE: Record<MarketRow["unit"], (n: number) => string> = {
  usd: (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  ngn: (n) => `₦${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  pts: (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
};

/** How a market row reads, for the prompt and the page: "+3.8% this week, up 2 weeks running". */
export function weekText(r: MarketRow): string {
  const change = r.week_pct === null ? "no change figure yet" : `${percent(r.week_pct)} ${sinceText(r.week_from)}`;
  const run = Math.abs(r.streak) >= 2 ? `, ${r.streak > 0 ? "up" : "down"} ${Math.abs(r.streak)} weeks running` : "";
  // More naira per dollar is a weaker naira, which is easy to read backwards.
  const naira = r.key === "naira" && r.week_pct ? ` (naira ${r.week_pct > 0 ? "weaker" : "stronger"})` : "";
  return change + naira + run;
}

export function buildDigestPrompt(instructions: string, items: Item[], rows: MarketRow[], recentTitles: string[], now: Date): string {
  return [
    instructions.trim(),
    "Task: the daily run. Write the week in one line, a note for each market row, and 2 or 3 upcoming events as scenarios.",
    today(now),
    holdings(items),
    `This week's markets:\n${rows.map((r) => `${r.key}: ${r.label} ${VALUE[r.unit](r.value)}, ${weekText(r)}`).join("\n")}`,
    `Stories from the last 7 days:\n${recentTitles.map((t) => `- ${t}`).join("\n") || "none"}`,
  ].join("\n\n");
}

/**
 * Keeps effects on real holdings (not topics) and only web links. Refuses the whole scenario if any of its own words
 * read as advice: a scenario with one outcome removed would mislead.
 */
export function toScenario(d: ScenarioDraftT, items: Item[]): { value: Pick<Scenario, "title" | "when_text" | "summary" | "outcomes" | "sources" | "confidence"> } | { error: string } {
  const words = [d.title, d.when, d.summary, ...d.outcomes.flatMap((o) => [o.label, o.summary, o.basis, ...o.effects.map((e) => e.why)])];
  if (adviceProblem(words.join("\n"))) return { error: "The answer drifted into advice. Ask it another way." };
  const holding = (n: number) => {
    const i = items[n - 1];
    return i && i.market !== "topic" ? i : undefined;
  };
  return {
    value: {
      title: d.title,
      when_text: d.when,
      summary: d.summary,
      confidence: d.confidence,
      outcomes: d.outcomes.map((o) => ({
        label: o.label,
        summary: o.summary,
        basis: o.basis,
        effects: o.effects.flatMap(({ item, ...e }) => {
          const i = holding(item);
          return i ? [{ item_id: i.id, ...e }] : [];
        }),
      })),
      sources: d.sources.filter((s) => /^https?:\/\//i.test(s.url)),
    },
  };
}

/** Market notes without advice and without blanks. */
export function cleanNotes(notes: DigestT["notes"]): Partial<Record<MarketKey, string>> {
  return Object.fromEntries(Object.entries(notes).flatMap(([k, v]) => (v?.trim() && !adviceProblem(v) ? [[k, v.trim()]] : [])));
}
