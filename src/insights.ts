import type { Event, Call } from "./review.ts";

type Flag = {
  kind: "conflict" | "interval" | "unclear";
  message: string;
  ids: string[];
};

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const clean = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

function report(text: string): [string, string] | undefined {
  const s = clean(text).replace(/[.!]+$/, "");
  const water = /^water supply(?: is| was)? (established|lost)$/.exec(s);
  if (water) return ["water supply", water[1]];
  if (/^(?:par|(?:we )?have par|par confirmed)$/.test(s)) return ["PAR", "PAR"];
  if (/^(?:no par|(?:we )?have no par)$/.test(s)) return ["PAR", "no PAR"];
  const floor =
    /^(?:we are on (?:the )?|location\s*:\s*)(first|second) floor$/.exec(s);
  if (floor) return ["location", `${floor[1]} floor`];
}

export function insights(
  events: readonly Event[],
  calls: readonly Call[],
  cutoff: number,
  interval: number,
): Flag[] {
  const flags: Flag[] = [];
  const completed = events
    .filter((e) => e.end <= cutoff)
    .sort((a, b) => a.end - b.end || a.start - b.start || cmp(a.id, b.id));
  const seen = new Map<string, { id: string; value: string }[]>();

  for (const e of completed) {
    if (
      e.kind === "unclear" ||
      /^(?:\[(?:unclear|unintelligible|inaudible)\]|(?:unclear|unintelligible|inaudible)\.?)$/.test(
        clean(e.text),
      )
    ) {
      flags.push({
        kind: "unclear",
        message: "Unclear transmission.",
        ids: [e.id],
      });
    }

    const sender = clean(e.from);
    const r = report(
      clean(e.text)
        .replace(
          /^(?:engine|truck|rescue|ladder|squad|chief|battalion|medic|tower|brush|ambulance|tanker)\s+[\da-z]+[.,]?\s+|^(?:command|control|dispatch)[.,]?\s+/,
          "",
        )
        .replace(/^has (a )?/, "have ")
        .replace(/^we have a /, "we have "),
    );
    if (
      !sender ||
      /^(?:unknown|unnamed|unidentified|n\/a|\?)$/.test(sender) ||
      !r
    )
      continue;
    const [topic, value] = r;
    const key = JSON.stringify([sender, topic]);
    const prior = seen.get(key) ?? [];
    for (const p of prior) {
      if (p.id !== e.id && p.value !== value) {
        flags.push({
          kind: "conflict",
          message: `Possible conflict in ${e.from.trim()}'s ${topic} reports: ${p.value} vs. ${value}.`,
          ids: [p.id, e.id],
        });
      }
    }
    prior.splice(0, prior.length, { id: e.id, value });
    seen.set(key, prior);
  }

  for (const { event, status } of calls) {
    const elapsed = cutoff - event.end;
    if (event.end <= cutoff && status !== "confirmed" && elapsed > interval) {
      flags.push({
        kind: "interval",
        message: `Call unconfirmed ${elapsed.toFixed(1)} seconds after the transmission ended.`,
        ids: [event.id],
      });
    }
  }

  return flags.sort(
    (a, b) =>
      cmp(a.kind, b.kind) ||
      cmp(a.ids[0], b.ids[0]) ||
      cmp(a.ids[1] ?? "", b.ids[1] ?? "") ||
      cmp(a.message, b.message),
  );
}
