import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { ago } from "@/lib/format";
import { isOlderThan, lagosDayStart } from "@/lib/status";
import { ITEM_COLUMNS, type Item, type Outcome, type Scenario } from "@/lib/types";
import { QUESTIONS_PER_DAY } from "@/lib/whatif";
import { EFFECT } from "../../alert-list";
import { DISCLAIMER, link } from "../../ui";
import { Ask, RefreshWhileWaiting } from "./ask";

const FREE_NOTE = "Drafted by a free model (FreeLLMAPI) while your Claude limit was reached, so check the sources.";
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function WhatIf() {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <WhatIfScreen />
    </Suspense>
  );
}

async function WhatIfScreen() {
  const supabase = await requireUser();
  const [scenarioRows, itemRows, today] = await Promise.all([
    supabase.from("opp_scenarios").select("*").order("created_at", { ascending: false }),
    supabase.from("opp_items").select(ITEM_COLUMNS),
    supabase.from("opp_scenarios").select("id", { count: "exact", head: true }).eq("kind", "question").gte("created_at", lagosDayStart().toISOString()),
  ]);
  const scenarios = (scenarioRows.data ?? []) as Scenario[];
  const items = new Map(((itemRows.data ?? []) as Item[]).map((i) => [i.id, i]));
  const questions = scenarios.filter((s) => s.kind === "question");
  // Picks keep the order the daily run gave them.
  const picks = scenarios.filter((s) => s.kind === "pick").reverse();
  const left = Math.max(0, QUESTIONS_PER_DAY - (today.count ?? 0));

  return (
    <main className="mx-auto max-w-xl px-5 pt-[max(env(safe-area-inset-top),1.5rem)] pb-8">
      <h1 className="text-3xl">What if</h1>
      <p className="mt-2 max-w-[60ch] text-muted">Ask how a change could reach your holdings. Each answer sets out two ways it could go, and what past cases showed.</p>
      <Ask left={left} />
      {questions.some((q) => q.status === "waiting") && <RefreshWhileWaiting />}

      {questions.length > 0 && (
        <section aria-labelledby="yours" className="mt-8">
          <h2 id="yours" className="text-2xl">
            Your questions
          </h2>
          <ul className="mt-2 divide-y divide-rule border-y border-rule">
            {questions.map((q) => (
              <li key={q.id} className="py-5">
                <p className="text-sm text-muted">
                  You asked <time dateTime={q.created_at}>{ago(q.created_at)}</time>
                </p>
                <p className="mt-1 font-semibold">{q.question}</p>
                {q.status === "waiting" && (
                  <p role="status" className="mt-2 text-muted">
                    {isOlderThan(q.created_at, 5) ? "Still waiting. Your laptop's worker answers while the laptop is on." : "Working on it…"}
                  </p>
                )}
                {q.status === "failed" && <p className="mt-2 font-semibold text-down">{q.error ?? "Claude couldn't answer this time. Ask it again."}</p>}
                {q.status === "done" && <ScenarioCard scenario={q} items={items} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="picks" className="mt-8">
        <h2 id="picks" className="text-2xl">
          Picked for your holdings
        </h2>
        {picks.length ? (
          <ul className="mt-2 divide-y divide-rule border-y border-rule">
            {picks.map((p) => (
              <li key={p.id} className="py-5">
                <ScenarioCard scenario={p} items={items} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 max-w-[60ch] text-muted">Each morning after 7:00 the worker picks up to three things coming up that could move your holdings.</p>
        )}
      </section>

      <p className="mt-8 max-w-[68ch] text-sm text-muted">These are possibilities drawn from past cases, not forecasts. {DISCLAIMER}</p>
    </main>
  );
}

function ScenarioCard({ scenario, items }: { scenario: Scenario; items: Map<string, Item> }) {
  const sources = scenario.sources ?? [];
  return (
    <article className="mt-1">
      {scenario.when_text && <p className="text-sm font-semibold text-cloth">{scenario.when_text}</p>}
      <h3 className="mt-0.5 text-xl leading-snug">{scenario.title}</h3>
      <p className="mt-1.5 max-w-[68ch]">{scenario.summary}</p>
      <div className="mt-3 flex flex-col gap-2">
        {(scenario.outcomes ?? []).map((o, i) => (
          <OutcomePanel key={i} outcome={o} items={items} open={i === 0} />
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">{scenario.confidence && `${capital(scenario.confidence)} confidence. `}{scenario.free && FREE_NOTE}</p>
      {sources.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer py-1 font-semibold text-cloth">Sources</summary>
          <ul className="mt-1 flex flex-col gap-1.5">
            {sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className={link}>
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}

function OutcomePanel({ outcome, items, open }: { outcome: Outcome; items: Map<string, Item>; open: boolean }) {
  // An item removed since the answer was written is left out.
  const effects = outcome.effects.flatMap((e) => {
    const item = items.get(e.item_id);
    return item ? [{ ...e, item }] : [];
  });
  const gain = effects.filter((e) => e.direction === "up");
  const lose = effects.filter((e) => e.direction === "down");
  return (
    <details open={open} className="rounded-lg bg-wash">
      <summary className="cursor-pointer px-4 py-3 font-semibold">{outcome.label}</summary>
      <div className="flex flex-col gap-3 px-4 pb-4">
        <p className="max-w-[68ch]">{outcome.summary}</p>
        <EffectList title="Tends to gain" colour="text-up" effects={gain} />
        <EffectList title="Tends to lose" colour="text-down" effects={lose} />
        <p className="max-w-[68ch] text-sm">
          <strong className="font-semibold">Based on: </strong>
          {outcome.basis}
        </p>
      </div>
    </details>
  );
}

function EffectList({ title, colour, effects }: { title: string; colour: string; effects: (Outcome["effects"][number] & { item: Item })[] }) {
  if (!effects.length) return null;
  return (
    <div>
      <h4 className="text-sm font-semibold text-muted">{title}</h4>
      <ul className="mt-1 flex flex-col gap-1.5">
        {effects.map((e, i) => (
          <li key={i}>
            <strong className={`font-semibold ${colour}`}>
              {e.item.symbol} · {capital(EFFECT[e.size])}
            </strong>{" "}
            {e.why}
          </li>
        ))}
      </ul>
    </div>
  );
}
