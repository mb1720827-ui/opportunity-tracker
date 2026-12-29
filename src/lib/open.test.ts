import { afterEach, expect, it, vi } from "vitest";
import { OPEN_ITEMS, openStories } from "./open";

const now = new Date().toUTCString();
const RSS = `<rss><channel><item><title>Oil jumps after supply cut</title><link>https://news.example/oil</link><pubDate>${now}</pubDate></item></channel></rss>`;
const seplat = OPEN_ITEMS.findIndex((i) => i.symbol === "SEPLAT") + 1;
const story = {
  title: "Oil jumps after a supply cut", summary: "Good news for Seplat: it sells oil at the higher price.",
  effects: [{ item: seplat, direction: "up", size: "moderate", reason: "It earns more per barrel." }],
  horizon: "weeks", confidence: "medium", confidence_reason: "Headlines only.", watch_for: [], sources: [1], category: "oil",
};

/** News feeds answer with one headline; Gemini answers with these stories, after any earlier statuses. */
function stub(stories: unknown[], ...statuses: number[]) {
  const asked: { model: string; input: { text: string }[] }[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (!url.includes("generativelanguage")) return new Response(RSS);
    asked.push(JSON.parse(String(init!.body)));
    const status = statuses.shift();
    if (status) return new Response("", { status });
    return Response.json({ status: "completed", steps: [{ type: "model_output", content: [{ text: JSON.stringify({ stories }) }] }] });
  });
  return asked;
}
afterEach(() => vi.unstubAllGlobals());

it("keeps good stories, and drops malformed ones, advice and invented sources", async () => {
  stub([story, { title: "x" }, { ...story, summary: "You should buy Seplat now." }, { ...story, sources: [99] }]);
  const alerts = await openStories("Rules.", "key");
  expect(alerts.map((a) => a.title)).toEqual([story.title]);
  expect(alerts[0]).toMatchObject({ effects: [{ item_id: "SEPLAT" }], sources: [{ url: "https://news.example/oil" }] });
});

it("uses the next model when the first is overloaded", async () => {
  const asked = stub([story], 503);
  expect(await openStories("Rules.", "key")).toHaveLength(1);
  expect(asked[1].model).not.toBe(asked[0].model);
});

it("throws when every model is busy, so the last good page stays up", async () => {
  stub([story], 503, 429);
  await expect(openStories("Rules.", "key")).rejects.toThrow("429");
});
