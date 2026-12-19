import { useEffect, useState } from "react";
import { matches, type Call, type Event } from "./review";
export type Line = { text: string; ids: string[] };
export type Result = {
  model: string;
  provider: string;
  ms: number;
  lines: Line[];
};
type Finding = { callId: string; replyId: string | null; reason: string };
export function Assist({
  events,
  calls,
  warnings,
  results,
  save,
  listen,
}: {
  events: Event[];
  calls: Call[];
  warnings: string[];
  results: Result[];
  save: (items: Result[]) => void;
  listen: (e: Event) => void;
}) {
  const [enabled, enable] = useState(false),
    [busy, set] = useState(false),
    [msg, tell] = useState(""),
    [consent, allow] = useState(false);
  const [control] = useState(() => new AbortController());
  useEffect(() => {
    if (
      location.protocol !== "file:" &&
      !document.getElementById("voice-arrive")
    )
      void fetch("/api/assist", { signal: control.signal })
        .then((r) => r.json())
        .then((d) => enable(d.enabled === true))
        .catch(() => {});
    return () => control.abort();
  }, [control]);
  async function run() {
    set(true);
    tell("Checking subscription routing and reviewing clips with Nexus Auto…");
    const reviewed = new Set(
      calls.filter((c) => c.status === "confirmed").map((c) => c.reply?.id),
    );
    const packet = {
      events,
      warnings,
      calls: calls.map((c) => ({
        id: c.event.id,
        status: c.status,
        reply: c.reply?.id,
        candidates: events
          .filter(
            (e) =>
              e.kind === "ack" && !reviewed.has(e.id) && matches(c.event, e),
          )
          .map((e) => e.id),
      })),
    };
    async function ask(stage: string, payload: unknown) {
      const res = await fetch("/api/assist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Overhear-Consent": "transcript",
        },
        body: JSON.stringify({ stage, packet: payload }),
        signal: control.signal,
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error);
      return data;
    }
    try {
      const b = await ask("nexus", packet);
      if (control.signal.aborted) return;
      save([
        {
          provider: b.provider,
          model: b.model,
          ms: b.ms,
          lines: [
            ...b.items.map((i: Finding) => ({
              text:
                (i.replyId ? "Proposed match" : "Insufficient evidence") +
                " · " +
                i.reason,
              ids: [i.callId, ...(i.replyId ? [i.replyId] : [])],
            })),
            ...b.draft,
          ],
        },
      ]);
      tell("Draft ready. Verify every line against the audio.");
    } catch (e) {
      tell(e instanceof Error ? e.message : "Review unavailable.");
    } finally {
      set(false);
      allow(false);
    }
  }
  return (
    <div className="assist">
      <h3>Nexus Auto · AI second opinion</h3>
      {enabled ? (
        <>
          <label>
            <input
              type="checkbox"
              checked={consent}
              disabled={busy}
              onChange={(e) => allow(e.target.checked)}
            />{" "}
            Send transcript, clip metadata and review status through Nexus Auto
            for one Codex review. Uses plan allowance. Audio stays local.
          </label>
          <button
            className="primary"
            disabled={!consent || busy || !events.length}
            onClick={run}
          >
            Generate draft
          </button>
        </>
      ) : (
        <p>
          Local mode · To use Nexus Auto, launch Start Overhear AI.cmd from the
          project folder. Review stays local until you consent.
        </p>
      )}
      <p role="status">{msg}</p>
      {results.map((r) => (
        <section key={r.provider}>
          <b>
            {r.provider} · {r.model} · {r.ms} ms · unverified draft
          </b>
          {r.lines.map((l, i) => (
            <p key={i}>
              {l.text}{" "}
              {l.ids.map((id) => (
                <button
                  key={id}
                  onClick={() => listen(events.find((e) => e.id === id)!)}
                >
                  Play {id}
                </button>
              ))}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}
