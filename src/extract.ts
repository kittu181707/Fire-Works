import type { Event } from "./review.ts";
export type Segment = Pick<Event, "start" | "end" | "text">;
export const numbers =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  );
const units =
  /\b(engine|truck|ladder|rescue|medic|squad|battalion|tanker|ambulance|chief|tower|brush)(?:\s*-\s*|\s+|(?=\d))(\d+|[a-z]+)\b/gi;
const title = (s: string) => s[0].toUpperCase() + s.slice(1).toLowerCase();
function unitNames(text: string) {
  const ids = new Set<string>();
  for (const match of text.matchAll(units)) {
    const raw = match[2].toLowerCase();
    const number = /^\d+$/.test(raw) ? Number(raw) : numbers.indexOf(raw);
    // Never truncate identifiers like "twenty one", "four zero" or "4 alpha".
    const tail = text
      .slice(match.index + match[0].length)
      .trimStart()
      .split(/\s/)[0];
    if (
      number < 0 ||
      number > 9999 ||
      numbers.includes(tail) ||
      /^(\d|alpha\b|bravo\b|charlie\b)/i.test(tail)
    )
      return [];
    ids.add(title(match[1]) + " " + number);
  }
  return [...ids];
}
export function extract(
  segment: Segment,
  channel: Event["channel"],
  index: number,
  defaultTarget: string | null = null,
): Event {
  const text = segment.text
    .toLowerCase()
    .replace(/[.,!?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const units = unitNames(text),
    unit = units.length === 1 ? units[0] : null;
  const stations = [...new Set(text.match(/\b(command|dispatch|control)\b/g))];
  const station = stations.length === 1 ? title(stations[0]) : null;
  const response =
    /\b(copy|copies|copied|received|acknowledge[ds]?|roger)\b/.test(text);
  const distress = /\bmay ?day\b/.test(text);
  const request =
    /\b(request(?:ing|s)?|need(?:ing)?|send|can you|require)\b/.test(text);
  const cancelled =
    /\b(?:no|negative|cancel(?:led)?|not|false|disregard) (?:a |the )?may ?day\b|\bmay ?day (?:cancelled|canceled|cleared)\b/.test(
      text,
    );
  const negative =
    /\b(no|negative|cancel(?:led)?|not|cannot|can't|didn't|don't|unable|disregard)\b/.test(
      text,
    );
  const maydayReply =
    /\b(?:copies|copy|received|acknowledge[ds]?) (?:your |the )?may ?day\b/.test(
      text,
    );
  let kind: Event["kind"] = "info";
  if (!text || cancelled) kind = "unclear";
  else if (distress && !maydayReply) kind = "mayday";
  else if ((negative && (response || request)) || (response && request))
    kind = "unclear";
  else if (response) kind = "ack";
  else if (request) kind = "request";
  let from = unit ?? "Unknown",
    to = station;
  let assumed = false;
  if (kind === "ack") {
    // A lone "copy" carries no speaker or addressee evidence. Direction must be explicit.
    const outgoing =
      /\b(command|dispatch|control) (?:copy|copies|copied|received|acknowledge[ds]?|roger)\b/.test(
        text,
      );
    if (
      outgoing &&
      station &&
      !/\b(?:to|does|did|can|will) (?:command|control|dispatch)\b/.test(text)
    ) {
      from = station;
      to = unit;
    } else {
      from = "Unknown";
      to = null;
    }
  } else if (
    unit &&
    station &&
    /\b(command|dispatch|control) to\b/.test(text)
  ) {
    from = station;
    to = unit;
  } else if (
    unit &&
    !station &&
    stations.length === 0 &&
    kind === "mayday" &&
    defaultTarget
  ) {
    to = defaultTarget;
    assumed = true;
  } else if (!unit && station && kind === "info" && /all units/.test(text)) {
    from = station;
    to = "All units";
  }
  if (kind === "unclear") {
    from = "Unknown";
    to = null;
  }
  return {
    ...segment,
    id: channel + "-" + index,
    channel,
    kind,
    from,
    to,
    assumed,
  };
}
