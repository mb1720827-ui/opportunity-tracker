// What Claude is asked, what it must return, and the checks its drafts pass before they become alerts.
import { z } from "zod";
import { adviceProblem, levelOf } from "./alerts";
import { percent } from "./format";
import type { Article } from "./news";
import { CATEGORIES, type Item, type Market, type NewAlert } from "./types";

export const Story = z.object({
  title: z.string().min(5).max(140),
  summary: z.string().min(10).max(700),
  effects: z
    .array(z.object({ item: z.number().int(), direction: z.enum(["up", "down", "unclear"]), size: z.enum(["small", "moderate", "large"]), reason: z.string().max(300) }))
    .min(1)
    .max(10),
  horizon: z.enum(["days", "weeks", "months"]),
  confidence: z.enum(["low", "medium", "high"]),
  confidence_reason: z.string().max(400),
  watch_for: z.array(z.string().max(200)).max(3),
  sources: z.array(z.number().int()).min(1).max(12),
  category: z.enum(CATEGORIES),
});
export type StoryT = z.infer<typeof Story>;
export const Analysis = z.object({ stories: z.array(Story).max(6) });

const KIND: Record<Market, string> = { ngx: "Nigerian share", us: "US share or fund", crypto: "crypto", topic: "topic" };

/** Amounts and prices paid stay out of the prompt: Claude only needs to know what is held. */
export function buildPrompt(instructions: string, items: Item[], articles: Article[], recentTitles: string[], now: Date): string {
  return [
    instructions.trim(),
    `Today is ${now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" })}.`,
    `What they hold or follow:\n${items
      .map((i, n) => {
        const label = i.market === "topic" ? i.name : `${i.name} (${i.symbol})`;
        const move = i.change_pct === null ? "" : `, ${percent(i.change_pct)} on its latest trading day`;
        return `${n + 1}. ${label}, ${KIND[i.market]}, ${i.quantity ? "held" : "followed"}${move}`;
      })
      .join("\n")}`,
    `Alerts they already have:\n${recentTitles.map((t) => `- ${t}`).join("\n") || "none"}`,
    `Headlines:\n${articles.map((a, n) => `${n + 1}. [${a.published_at.slice(0, 10)}, ${a.source}] ${a.title}${a.snippet ? ` | ${a.snippet}` : ""}`).join("\n")}`,
  ].join("\n\n");
}

/** Keeps only stories that point at real items and real headlines and give no advice. */
export function toAlerts(stories: StoryT[], items: Item[], articles: Article[]): { alerts: NewAlert[]; rejected: string[] } {
  const held = new Set(items.filter((i) => i.quantity).map((i) => i.id));
  const alerts: NewAlert[] = [];
  const rejected: string[] = [];
  for (const s of stories) {
    const effects = s.effects.flatMap(({ item, ...e }) => (items[item - 1] ? [{ item_id: items[item - 1].id, ...e }] : []));
    const used = [...new Set(s.sources)].flatMap((n) => articles[n - 1] ?? []);
    const advice = adviceProblem([s.title, s.summary, s.confidence_reason, ...s.watch_for, ...effects.map((e) => e.reason)].join("\n"));
    if (!effects.length || !used.length || advice) {
      rejected.push(`${s.title}: ${advice ? `reads as advice ("${advice}")` : "no real item or source"}`);
      continue;
    }
    alerts.push({
      kind: "news",
      level: levelOf(effects, s.confidence, held),
      category: s.category,
      title: s.title,
      summary: s.summary,
      effects,
      horizon: s.horizon,
      confidence: s.confidence,
      confidence_reason: s.confidence_reason,
      watch_for: s.watch_for,
      sources: used.map(({ title, url, source }) => ({ title, url, source })),
      dedupe_key: `news:${used[0].key}`,
    });
  }
  return { alerts, rejected };
}
