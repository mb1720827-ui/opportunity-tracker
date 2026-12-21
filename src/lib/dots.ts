// Stories as dots on the cloth: left of a thread if they push prices down, right if up, a ring if unclear.
import type { Alert, Direction, Size } from "./types";

export interface Dot {
  direction: Direction;
  size: Size;
  /** New, high impact and a large effect: drawn in turmeric. */
  high: boolean;
}

/** The stories touching a group's shares, newest first. Price moves aren't stories, so they get no dot. */
export function dotsForGroup(ids: Set<string>, alerts: Alert[]): Dot[] {
  return alerts.flatMap((a) =>
    a.kind === "news" ? a.effects.filter((e) => ids.has(e.item_id)).map((e) => ({ direction: e.direction, size: e.size, high: a.level === "high" && e.size === "large" && !a.read_at })) : [],
  );
}
