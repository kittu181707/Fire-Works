import type { Call } from "./review";

export function summarize(calls: readonly Call[]): {
  confirmed: number;
  pending: number;
  priority: Call | null;
  longestDelay: number | null;
} {
  let confirmed = 0;
  let longestDelay: number | null = null;
  const pending: Call[] = [];

  for (const call of calls) {
    if (call.status === "confirmed" && call.reply != null) {
      confirmed++;
      const delay = call.reply.start - call.event.end;
      longestDelay =
        longestDelay === null ? delay : Math.max(longestDelay, delay);
    } else {
      pending.push(call);
    }
  }

  pending.sort((a, b) => {
    const rank = (c: Call) =>
      c.event.kind === "mayday" ? 0 : c.event.kind === "request" ? 1 : 2;
    const kindDiff = rank(a) - rank(b);
    if (kindDiff) return kindDiff;
    const startDiff = a.event.start - b.event.start;
    if (startDiff) return startDiff;
    return a.event.id < b.event.id ? -1 : a.event.id > b.event.id ? 1 : 0;
  });

  return {
    confirmed,
    pending: pending.length,
    priority: pending[0] ?? null,
    longestDelay,
  };
}
