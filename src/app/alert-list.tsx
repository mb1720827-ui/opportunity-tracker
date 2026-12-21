import { ago } from "@/lib/format";
import type { Alert, Effect, Item } from "@/lib/types";

const ARROW = { up: "▲", down: "▼", unclear: "◆" } as const;
const COLOUR = { up: "text-up", down: "text-down", unclear: "text-muted" } as const;
const PUSH = { up: "could rise", down: "could fall", unclear: "could go either way" } as const;
const BY = { small: " a little", moderate: "", large: " a lot" } as const;
const HORIZON: Record<string, string> = { days: "Likely to show within days.", weeks: "Likely to show over weeks.", months: "Likely to show over months." };
const SURE: Record<string, string> = { low: "Not very sure.", medium: "Fairly sure.", high: "Quite sure." };

function EffectLine({ effect, item }: { effect: Effect; item: Item }) {
  // A topic such as an interest rate rising is neither good nor bad, so it gets no colour.
  const colour = item.market === "topic" ? "text-ink" : COLOUR[effect.direction];
  return (
    <li className="grid grid-cols-[1.25rem_minmax(0,1fr)]">
      <span aria-hidden className={colour}>
        {ARROW[effect.direction]}
      </span>
      <span>
        <strong className={`font-semibold ${colour}`}>
          {item.symbol} {PUSH[effect.direction]}
          {effect.direction !== "unclear" && BY[effect.size]}.
        </strong>{" "}
        {effect.reason}
      </span>
    </li>
  );
}

export function AlertItem({ alert, items }: { alert: Alert; items: Map<string, Item> }) {
  // An item removed since the alert was made is left out.
  const effects = alert.effects.flatMap((effect) => {
    const item = items.get(effect.item_id);
    return item ? [{ effect, item }] : [];
  });
  return (
    <li id={`a-${alert.id}`} className="scroll-mt-4 px-3 py-5">
      <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
        {!alert.read_at && <span className="font-semibold text-ink">New</span>}
        <time dateTime={alert.created_at}>{ago(alert.created_at)}</time>
        {alert.level === "high" && <span className="rounded bg-turmeric px-1.5 font-semibold text-ink">High impact</span>}
      </p>
      <h3 className="mt-1 text-xl leading-snug">{alert.title}</h3>
      <p className="mt-1.5 max-w-[68ch]">{alert.summary}</p>
      {alert.kind === "news" && (
        <>
          <ul className="mt-3 flex max-w-[68ch] flex-col gap-2">
            {effects.map(({ effect, item }) => (
              <EffectLine key={item.id} effect={effect} item={item} />
            ))}
          </ul>
          <details className="mt-3 max-w-[68ch]">
            <summary className="cursor-pointer py-1 font-semibold text-cloth">How sure this is, and sources</summary>
            <div className="mt-2 flex flex-col gap-3 rounded-lg bg-wash p-4">
              <p>
                <strong className="font-semibold">{SURE[alert.confidence ?? "low"]}</strong> {alert.confidence_reason} {HORIZON[alert.horizon ?? ""]}
              </p>
              {alert.watch_for.length > 0 && (
                <div>
                  <p className="font-semibold">What would settle it</p>
                  <ul className="list-disc pl-5">
                    {alert.watch_for.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <p className="font-semibold">Read the reports</p>
                <ul className="flex flex-col gap-1.5">
                  {alert.sources.map((s) => (
                    <li key={s.url}>
                      <a href={s.url} target="_blank" rel="noreferrer" className="text-cloth underline underline-offset-2">
                        {s.title}
                      </a>{" "}
                      <span className="text-muted">({s.source})</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </details>
        </>
      )}
    </li>
  );
}
