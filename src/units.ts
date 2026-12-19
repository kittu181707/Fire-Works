import { numbers } from "./extract.ts";
import type { Event } from "./review";

export function unitBoard(
  events: readonly Event[],
  cutoff: number,
  roster: readonly string[],
) {
  type Row = {
    name: string;
    last: Event | null;
    par: Event | null;
    listed: boolean;
    detail: { clip: Event; text: string } | null;
    parMention: Event | null;
  };
  const rows = new Map<string, Row>();
  const add = (name: string, listed: boolean): Row => {
    name = name.trim();
    const key = name.toLowerCase();
    let row = rows.get(key);
    if (!row) {
      row = {
        name,
        last: null,
        par: null,
        listed,
        detail: null,
        parMention: null,
      };
      rows.set(key, row);
    }
    return row;
  };

  for (const name of roster)
    if (name.trim() && name.trim().toLowerCase() !== "unknown") add(name, true);

  for (const event of events) {
    const key = event.from.trim().toLowerCase();
    if (!key || key === "unknown" || !(event.end <= cutoff)) continue;

    const row = add(event.from, false);
    if (!row.last || event.end > row.last.end) row.last = event;

    const text = event.text
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ")
      .replace(/^([a-z]+) ([a-z]+)\b/, (match, unit, n) =>
        numbers.includes(n) ? unit + " " + numbers.indexOf(n) : match,
      );
    if (
      /\bpar\b/.test(text) &&
      (!row.parMention || event.end > row.parMention.end)
    )
      row.parMention = event;
    if (text.includes("?")) continue;
    const detail = event.text.match(
      /\b(?:starting search|assigned to|moving to|standing by at|now at|we are (?:at|on)|on the (?:first|second|third|fourth) floor|trapped on)\b[^.!?]*/i,
    );
    if (
      detail &&
      event.kind !== "ack" &&
      (!row.detail || event.end > row.detail.clip.end)
    )
      row.detail = { clip: event, text: detail[0] };
    const self = /^(?:we|i)\s+have\s+(?:a\s+)?par[.!]?$/;
    let positive = self.test(text);
    if (text.startsWith(key)) {
      const rest = text.slice(key.length);
      positive ||=
        /^\s+has\s+(?:a\s+)?par[.!]?$/.test(rest) ||
        (/^(?:,|\s)/.test(rest) && self.test(rest.replace(/^,?\s*/, "")));
    }
    if (positive && (!row.par || event.end > row.par.end)) row.par = event;
  }

  return [...rows.values()];
}
