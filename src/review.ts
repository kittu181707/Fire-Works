export type Event = {
  id: string;
  start: number;
  end: number;
  channel: "A" | "B";
  from: string;
  to: string | null;
  kind: "request" | "mayday" | "ack" | "info" | "unclear";
  text: string;
  assumed?: boolean;
};

export type Decision = { callId: string; ackId: string | null; at: number };

export type Call = {
  event: Event;
  status: "open" | "uncertain" | "suggested" | "confirmed" | "rejected";
  reply?: Event;
  reason: string;
};

function sameUnit(a: string | null, b: string | null): boolean {
  return a !== null && b !== null && a.toLowerCase() === b.toLowerCase();
}

function topic(text: string) {
  const labels = [
    /\bmay ?day\b/i,
    /\b(?:line|hose|water supply)\b/i,
    /\b(?:ambulance|medic|medical)\b/i,
    /\b(?:ladder|ventilation)\s+(?:team|needed|request)\b/i,
  ];
  return labels.findIndex((pattern) => pattern.test(text));
}
export function matches(call: Event, ack: Event): boolean {
  return (
    ack.start > call.end &&
    (topic(call.text) < 0 ||
      topic(ack.text) < 0 ||
      topic(call.text) === topic(ack.text)) &&
    call.from !== "Unknown" &&
    ack.from !== "Unknown" &&
    sameUnit(call.to, ack.from) &&
    sameUnit(call.from, ack.to)
  );
}

export function review(
  events: readonly Event[],
  time: number,
  decisions: readonly Decision[] = [],
): Call[] {
  const completed = events
    .filter((event) => event.end <= time)
    .sort(
      (a, b) =>
        a.end - b.end ||
        a.start - b.start ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  const calls: Call[] = [];
  const callsById = new Map<string, Call>();
  const acksById = new Map<string, Event>();

  for (const event of completed) {
    if (event.kind === "ack") {
      acksById.set(event.id, event);
    } else if (event.kind === "request" || event.kind === "mayday") {
      const call: Call = {
        event,
        status: "open",
        reason: "No matching acknowledgment yet.",
      };
      calls.push(call);
      callsById.set(event.id, call);
    }
  }

  const latest = new Map<string, Decision>();
  for (const decision of decisions) {
    if (!(decision.at <= time)) continue;
    const call = callsById.get(decision.callId);
    if (!call) continue;
    if (decision.ackId !== null) {
      const ack = acksById.get(decision.ackId);
      if (!ack || !matches(call.event, ack)) continue;
    }
    const previous = latest.get(decision.callId);
    if (!previous || decision.at >= previous.at) {
      latest.set(decision.callId, decision);
    }
  }

  const reserved = new Set<string>();
  const reviewed = new Set<string>();
  const orderedDecisions = [...latest.values()].sort(
    (a, b) =>
      b.at - a.at || (a.callId < b.callId ? -1 : a.callId > b.callId ? 1 : 0),
  );
  for (const decision of orderedDecisions) {
    const call = callsById.get(decision.callId)!;
    reviewed.add(decision.callId);
    if (decision.ackId === null) {
      call.status = "rejected";
      call.reason = "Reviewer rejected the match.";
    } else if (reserved.has(decision.ackId)) {
      call.status = "uncertain";
      call.reason =
        "Reviewer selected a reply already confirmed for another call.";
    } else {
      reserved.add(decision.ackId);
      call.status = "confirmed";
      call.reply = acksById.get(decision.ackId)!;
      call.reason = "Reviewer confirmed this acknowledgment.";
    }
  }

  for (const ack of completed) {
    if (ack.kind !== "ack" || reserved.has(ack.id)) continue;
    const bareCopy = ack.to === null;
    const candidates = calls.filter(
      ({ event, status }) =>
        !reviewed.has(event.id) &&
        (status === "open" ||
          status === "uncertain" ||
          status === "suggested") &&
        (bareCopy
          ? ack.start > event.end &&
            (ack.from === "Unknown" || sameUnit(event.to, ack.from))
          : matches(event, ack)),
    );

    if (bareCopy || candidates.length > 1) {
      for (const call of candidates) {
        if (call.status === "suggested") continue;
        call.status = "uncertain";
        call.reason = bareCopy
          ? "Reply direction or recipient is unclear."
          : "This acknowledgment could answer more than one call.";
      }
    } else if (candidates.length === 1) {
      const call = candidates[0];
      if (call.status === "suggested") continue;
      call.status = "suggested";
      call.reply = ack;
      call.reason =
        ack.from +
        " addressed " +
        call.event.from +
        ". Check the reply before confirming.";
      reserved.add(ack.id);
    }
  }
  return calls;
}
