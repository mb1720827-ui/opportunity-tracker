import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { OPEN_ITEMS, openStories } from "@/lib/open";
import type { Alert } from "@/lib/types";
import { AlertItem } from "../alert-list";
import { DISCLAIMER, link } from "../ui";
import { Picker } from "./picker";

export const metadata: Metadata = {
  title: "Opportunity Tracker: what the news could mean for your money",
  description: "Pick what you own and see which news could move it, and why. Free, no sign-up.",
};

/** One shared page for everyone, remade at most every 3 hours, so more visitors never means more AI use. */
export default async function OpenPage() {
  "use cache";
  const key = process.env.GEMINI_API_KEY;
  let stories: Alert[] | null = null;
  // A build never calls the AI: the first visit after it does. When a refresh fails it throws, and the last page stays.
  if (key && process.env.NEXT_PHASE !== "phase-production-build") {
    stories = await openStories(await readFile(join(process.cwd(), "worker/prompt.md"), "utf8"), key);
  }
  if (stories) cacheLife({ stale: 300, revalidate: 3 * 3600, expire: 7 * 86_400 });
  else cacheLife({ stale: 30, revalidate: 30, expire: 7 * 86_400 });

  const items = new Map(OPEN_ITEMS.map((i) => [i.id, i]));
  const updated = new Date().toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
  return (
    <main className="mx-auto max-w-xl px-5 pt-[max(env(safe-area-inset-top),1.5rem)] pb-8">
      <h1 className="text-3xl">What could the news do to your money?</h1>
      <p className="mt-2 text-muted">Pick what you own or follow. You see the news that could move it, and why. No sign-up: your picks stay on this device.</p>
      {stories ? (
        <Picker
          choices={OPEN_ITEMS.map((i) => i.symbol)}
          stories={stories.map((s) => ({ id: s.id, about: s.effects.map((e) => e.item_id), story: <AlertItem alert={s} items={items} dated /> }))}
        />
      ) : (
        <p className="mt-6 rounded-lg bg-wash p-4">Today&apos;s stories are being gathered. Refresh this page in a minute.</p>
      )}
      <footer className="mt-8 flex flex-col gap-3 border-t border-rule pt-6 text-sm text-muted">
        {stories && <p>Updated {updated}, Lagos time. An AI (Google Gemini) picks and explains the stories from public headlines, so it can be wrong.</p>}
        <p>{DISCLAIMER}</p>
        <p>
          <Link href="/login" className={link}>
            Owner sign-in
          </Link>
        </p>
      </footer>
    </main>
  );
}
