import { Challenge } from "./Challenge";
import { report } from "./report";
import { Assist, type Result } from "./Assist";
import { Sessions, type Log, type State } from "./Sessions";
import { insights } from "./insights";
import { unitBoard } from "./units";
import { matches } from "./review";
import { summarize } from "./debrief";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  Pencil,
  Upload,
  AudioLines,
  ArrowDownToLine,
  Check,
  ChevronDown,
  Clock3,
  FileText,
  Flag,
  Headphones,
  Info,
  ListFilter,
  Pause,
  Play,
  Radio,
  RotateCcw,
  RotateCw,
  TriangleAlert,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";
import "./challenge.css";
import {
  choices,
  loadClips,
  mix,
  waveform,
  Transport,
  type Branch,
  type Channel,
  type Mix,
} from "./audio";
import { review, type Event, type Decision } from "./review";
import { ImportAudio } from "./ImportAudio";
import type { Analysis } from "./analysis";
import { extract } from "./extract";
const fmt = (t: number) =>
  [Math.floor(t / 60), Math.floor(t % 60)]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
const labels = {
  request: "Request",
  mayday: "Mayday",
  ack: "Reply",
  info: "Update",
  unclear: "Unclear",
};
const names = {
  open: "Open",
  uncertain: "Unclear",
  suggested: "Proposed",
  confirmed: "Confirmed",
  rejected: "Rejected",
};
function App() {
  const [recordings, load] = useState<Record<Branch, Mix>>();
  const [error, fail] = useState("");
  useEffect(() => {
    loadClips()
      .then((c) =>
        load({
          line: mix(c, "line"),
          truck: mix(c, "truck"),
          bare: mix(c, "bare"),
        }),
      )
      .catch((e) => fail(e.message));
  }, []);
  if (!recordings)
    return (
      <main>
        <h2>
          {error ? "Unable to prepare drill" : "Preparing training audio…"}
        </h2>
        {error && (
          <p>{error} Run npm run dev with local speech voices installed.</p>
        )}
      </main>
    );
  return <Studio recordings={recordings} />;
}
function Studio({ recordings }: { recordings: Record<Branch, Mix> }) {
  const [challenge, setChallenge] = useState(
    () =>
      location.hash === "#challenge" ||
      document.documentElement.hasAttribute("data-challenge"),
  );
  const [interval, setIntervalSeconds] = useState(10);
  const [revision, bump] = useState(0);
  const [book, updateBook] = useState<
    Record<string, { notes: string; history: Log[]; ai: Result[] }>
  >({});
  const [roster, setRoster] = useState("");
  const [branch, change] = useState<Branch>("line");
  const [analysis, setAnalysis] = useState<Analysis>();
  const [importing, setImport] = useState(false);
  const [editing, edit] = useState<Event>();
  const editor = useRef<HTMLDialogElement>(null);
  const [custom, setCustom] = useState<Decision[]>([]);
  const scope = analysis ? "audio" : branch;
  const entry = book[scope] ?? { notes: "", history: [], ai: [] };
  const { notes, history, ai } = entry;
  function patch(diff: Partial<typeof entry>) {
    updateBook((old) => ({
      ...old,
      [scope]: { ...(old[scope] ?? entry), ...diff },
    }));
  }
  function log(id: string, action: string, reply?: string) {
    patch({
      history: [
        ...history,
        { id, action, reply, at: cutoff, when: new Date().toISOString() },
      ],
      ai: [],
    });
    bump((n) => n + 1);
  }
  const data = analysis ?? recordings[branch];
  const length = data.tracks.A.duration;
  const pct = (t: number) => (100 * t) / length + "%";
  const channels: Channel[] = analysis?.count === 1 ? ["A"] : ["A", "B"];
  const title = analysis?.title ?? "Millbrook warehouse";
  const provenance = analysis
    ? `Zipformer · ${analysis.seconds.toFixed(1)} s processing · rule-based matching`
    : "Annotated training transcript";
  const original = (e: Event) =>
    analysis?.original.find((row) => row.id === e.id)?.text ?? e.text;
  const { events } = data;
  const waves = useMemo(
    () => ({ A: waveform(data.tracks.A), B: waveform(data.tracks.B) }),
    [data],
  );
  const [playing, run] = useState(false),
    [now, setNow] = useState(0),
    [speed, pace] = useState(1);
  const [audible, mute] = useState({ A: true, B: true });
  const [follow, track] = useState(false);
  const [filter, show] = useState("All");
  const [decisions, record] = useState<Record<Branch, Decision[]>>({
    line: [],
    truck: [],
    bare: [],
  });
  const [clip, mark] = useState<string | null>(null);
  const player = useRef<Transport | null>(null);
  const about = useRef<HTMLDialogElement>(null);
  const mayday = events.find(
    (e) => e.kind === "mayday" && (!follow || e.end <= now),
  );
  const snapshot: State = {
    branch,
    analysis,
    decisions: analysis ? custom : decisions[branch],
    now,
    follow,
    roster,
    interval,
    notes,
    history,
    ai,
  };
  function restore(s: State) {
    stop();
    change(s.branch);
    setAnalysis(s.analysis);
    setRoster(s.roster);
    setNow(s.now);
    track(s.follow);
    show("All");
    mute({ A: true, B: true });
    setIntervalSeconds(s.interval);
    if (s.analysis) setCustom(s.decisions);
    else record({ ...decisions, [s.branch]: s.decisions });
    updateBook({
      ...book,
      [s.analysis ? "audio" : s.branch]: {
        history: s.history,
        ai: s.ai,
        notes: s.notes,
      },
    });
    bump((n) => n + 1);
  }
  function switchAudio(next?: Analysis) {
    stop();
    setNow(0);
    show("All");
    track(false);
    mute({ A: true, B: true });
    setRoster("");
    updateBook((old) => ({
      ...old,
      audio: { history: [], ai: [], notes: "" },
    }));
    bump((n) => n + 1);
    setAnalysis(next);
    setCustom([]);
    setImport(false);
  }
  function correct(text: string) {
    if (!analysis || !editing) return;
    if (text !== editing.text) {
      const next = events.map((e, i) =>
        e.id === editing.id
          ? {
              ...extract(
                { start: e.start, end: e.end, text },
                e.channel,
                i,
                analysis.defaultTarget,
              ),
              id: e.id,
            }
          : e,
      );
      log(
        editing.id,
        "Transcript changed from “" +
          editing.text +
          "” to “" +
          text +
          "”. Related decisions reset.",
      );
      setAnalysis({ ...analysis, events: next });
      setCustom(
        custom.filter((d) => d.callId !== editing.id && d.ackId !== editing.id),
      );
    }
    editor.current?.close();
    edit(undefined);
  }
  const cutoff = follow ? now : length;
  const units = unitBoard(events, cutoff, roster.split(","));
  const calls = review(
    events,
    cutoff,
    analysis ? custom : decisions[branch],
  ).sort(
    (x, y) =>
      Number(y.event.kind === "mayday") - Number(x.event.kind === "mayday"),
  );
  const flags = insights(events, calls, cutoff, interval);
  const completed = events.filter((e) => e.end <= cutoff);
  const byId = (id: string) => events.find((e) => e.id === id)!;
  const { confirmed, pending, priority, longestDelay } = summarize(calls);
  const nextCall = priority?.event;
  const overview = [
    confirmed + " confirmed",
    pending + " unconfirmed",
    ...(longestDelay === null
      ? []
      : ["Longest confirmed reply gap " + longestDelay.toFixed(1) + " s"]),
  ].join(" · ");
  const visible = events.filter(
    (e) =>
      (!follow || e.end <= cutoff) &&
      (filter === "All" || e.channel === filter),
  );
  function stop() {
    player.current?.halt();
    run(false);
    mark(null);
  }
  function start(at = now, rate = speed, part?: Event) {
    if (at >= length) at = 0;
    const output = (player.current ??= new Transport());
    const mixState = part
      ? { A: part.channel === "A", B: part.channel === "B" }
      : audible;
    output.play(data, at, rate, mixState, part?.end);
    mark(part?.id ?? null);
    setNow(at);
    run(true);
  }
  function seek(t: number) {
    t = Math.max(0, Math.min(length, t));
    if (playing && t < length) start(t);
    else {
      stop();
      setNow(t);
    }
  }
  function toggle() {
    if (playing) stop();
    else start();
  }
  function listen(e: Event) {
    if (clip === e.id) stop();
    else start(e.start, speed, e);
  }
  function decide(id: string, reply: string | null | undefined) {
    log(
      id,
      reply === undefined
        ? "Undid review"
        : reply === null
          ? "Rejected match"
          : "Confirmed reply",
      reply ?? undefined,
    );
    const next = (analysis ? custom : decisions[branch]).filter(
      (d) => d.callId !== id,
    );
    if (reply !== undefined)
      next.push({ callId: id, ackId: reply, at: cutoff });
    if (analysis) setCustom(next);
    else record({ ...decisions, [branch]: next });
  }
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    function tick() {
      const audio = player.current!;
      const t = audio.time();
      setNow(t);
      if (t >= audio.stopAt) {
        stop();
        return;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  useEffect(
    () => () => {
      player.current?.halt();
      void player.current?.ctx.close();
    },
    [],
  );
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        challenge ||
        e.target !== document.body ||
        document.querySelector("dialog[open]") ||
        importing ||
        editing
      )
        return;
      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      }
      if (e.key === "ArrowRight") seek(now + 5);
      if (e.key === "ArrowLeft") seek(now - 5);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function exportReview(playable = false) {
    const safe = (s: string) =>
      s.replace(/\s+/g, " ").replace(/[\\\x60*_[\]<>|]/g, "\\$&");
    const ref = (e: Event) =>
      "[" + e.channel + " " + fmt(e.start) + "](#tx-" + e.id + ")";
    const lines = [
      "# Overhear / " + title.replace(/[<>\[\]`*_]/g, ""),
      "Training only · " + provenance,
      (analysis ? "Audio review" : "Scenario " + choices[branch]) +
        " · Channel " +
        channels.join(" + ") +
        " through " +
        fmt(cutoff),
      ...(analysis
        ? [
            "Check every finding against the audio. Speech recognition can miss transmissions.",
            ...analysis.warnings,
          ]
        : []),
      "",
      "## Debrief",
      overview,
      ...(nextCall
        ? [
            "Review first — " +
              fmt(nextCall.start) +
              " · Channel " +
              nextCall.channel +
              " · " +
              labels[nextCall.kind] +
              " from " +
              nextCall.from,
          ]
        : []),
      "",
      "## Calls",
      ...calls.map(
        (c) =>
          "- " +
          ref(c.event) +
          " " +
          c.event.from +
          " (" +
          labels[c.event.kind] +
          ") — " +
          names[c.status] +
          ". " +
          c.reason +
          (c.event.assumed ? " Assumed recipient is " + c.event.to + "." : "") +
          (c.reply ? " Reply at " + ref(c.reply) : "") +
          (c.status === "confirmed"
            ? ""
            : " · Checked " +
              channels.join(" + ") +
              " from " +
              fmt(c.event.end) +
              " through " +
              fmt(cutoff) +
              ". Verify recording coverage."),
      ),
      "",
      "## Units heard and roster",
      "PAR candidates require audio verification. A missing response does not establish unit status.",
      ...units.map(
        (u) =>
          "- " +
          safe(u.name) +
          (u.listed ? " (roster)" : "") +
          " · " +
          (u.last ? "Last heard " + ref(u.last) : "No transmission detected") +
          (u.detail
            ? " · Reported “" + safe(u.detail.text) + "” " + ref(u.detail.clip)
            : "") +
          (u.parMention && u.parMention.id !== u.par?.id
            ? " · Review PAR wording " + ref(u.parMention)
            : u.par
              ? " · Possible PAR " + ref(u.par)
              : u.listed
                ? " · No explicit PAR detected"
                : ""),
      ),
      "",
      "## Review flags",
      "Instructor interval " + interval + " s. This is a training preference.",
      ...flags.map(
        (f) =>
          "- " +
          safe(f.message) +
          " " +
          f.ids.map((id) => ref(byId(id))).join(" "),
      ),
      "",
      "## Review history",
      ...history
        .filter((h) => h.at <= cutoff && byId(h.id).end <= cutoff)
        .map(
          (h) =>
            "- " +
            h.when +
            " · " +
            ref(byId(h.id)) +
            " " +
            safe(h.action) +
            (h.reply ? " " + ref(byId(h.reply)) : ""),
        ),
      ...(!follow
        ? [
            "",
            "## Instructor notes",
            safe(notes),
            ...ai.flatMap((r) => [
              "",
              "## Unverified draft · " +
                safe(r.provider) +
                " · " +
                safe(r.model) +
                " · " +
                r.ms +
                " ms",
              ...r.lines.map(
                (l) =>
                  "- " +
                  safe(l.text) +
                  " " +
                  l.ids.map((id) => ref(byId(id))).join(" "),
              ),
            ]),
          ]
        : []),
      "",
      "## Transmission log",
      ...events
        .filter((e) => e.end <= cutoff)
        .map(
          (e) =>
            '- <a id="tx-' +
            e.id +
            '"></a>' +
            fmt(e.start) +
            " [" +
            e.channel +
            "] " +
            e.from +
            ": " +
            (safe(e.text) || "[Untranscribed]") +
            (e.text !== original(e)
              ? ` (edited, originally “${safe(original(e))}”)`
              : "") +
            (e.assumed ? " (assumed recipient " + e.to + ")" : ""),
        ),
    ];
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(
        [
          playable
            ? report(lines, completed, data.tracks, channels, cutoff)
            : lines.join("\n"),
        ],
        { type: playable ? "text/html" : "text/markdown" },
      ),
    );
    link.download =
      "overhear-" +
      (analysis ? "recording" : branch) +
      (playable ? ".html" : ".md");
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  if (challenge)
    return (
      <Challenge
        recordings={recordings}
        exit={(b) => {
          change(b);
          setNow(0);
          track(false);
          setChallenge(false);
          show("All");
          mute({ A: true, B: true });
          window.scrollTo(0, 0);
        }}
      />
    );
  return (
    <>
      <header>
        <div className="shell nav">
          <div className="brand">
            <img src="/mark.svg" alt="" />
            Overhear
          </div>
          <span className="navline" />
          <div className="workspace">
            <Headphones />
            Training workspace
          </div>
          <button
            className="about"
            aria-label="About this drill"
            onClick={() => about.current?.showModal()}
          >
            <Info />
            About this drill
          </button>
          {location.protocol !== "file:" &&
            !document.getElementById("voice-arrive") && (
              <button
                className="analyze"
                onClick={() => {
                  stop();
                  setImport(true);
                }}
              >
                <Upload />
                Analyze audio
              </button>
            )}
          <button
            className="export"
            aria-label="Export review"
            onClick={() => exportReview()}
          >
            <ArrowDownToLine /> Export review
          </button>
        </div>
      </header>
      <main className="shell">
        <section className="intro">
          <div>
            <div className="eyebrow">
              <span />
              {analysis ? (
                <>
                  Audio review <b>/</b> Local transcription
                </>
              ) : (
                <>
                  Training replay <b>/</b> Drill 01
                </>
              )}
            </div>
            <h1>{title}</h1>
            <div className="details">
              <Radio />
              {channels.length === 1 ? "1 channel" : "2 channels"}
              <i /> <Clock3 />
              {Number(length.toFixed(1))} seconds
              <i /> {analysis ? "English · Zipformer" : "Synthetic audio"}
            </div>
          </div>
          {analysis ? (
            <button className="back" onClick={() => switchAudio()}>
              <Undo2 /> Back to annotated drill
            </button>
          ) : (
            <div className="scenario">
              <div>Who does Command answer?</div>
              <div className="seg">
                {(Object.keys(choices) as Branch[]).map((b) => (
                  <button
                    key={b}
                    aria-pressed={b === branch}
                    onClick={() => {
                      if (b === branch) return;
                      stop();
                      change(b);
                      setNow(0);
                      show("All");
                      mute({ A: true, B: true });
                    }}
                  >
                    {choices[b]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
        {analysis && (
          <div className="notice">
            <div>
              <strong>{provenance}</strong> · Check the audio before confirming.
              Use the pencil to correct a transcript.
            </div>
            {analysis.warnings.map((w) => (
              <div role="alert" key={w}>
                {w}
              </div>
            ))}
          </div>
        )}
        <section className="deck" aria-label="Audio player">
          <div className="mixer">
            <div className="scale">
              {Array.from({ length: 6 }, (_, i) => (length * i) / 5).map(
                (t) => (
                  <span key={t}>{fmt(t)}</span>
                ),
              )}
            </div>
            {channels.map((ch) => (
              <div
                className={"lane ch" + ch + (!audible[ch] ? " muted" : "")}
                key={ch}
              >
                <button
                  aria-label={(audible[ch] ? "Mute " : "Unmute ") + ch}
                  aria-pressed={audible[ch]}
                  className="channel"
                  onClick={() => {
                    const other = ch === "A" ? "B" : "A";
                    const next = { ...audible, [ch]: !audible[ch] };
                    if (!next[ch] && channels.length === 2) next[other] = true;
                    mute(next);
                    if (clip) stop();
                    else if (player.current)
                      for (const c of channels)
                        player.current.volume[c].gain.value = next[c]
                          ? 0.85
                          : 0;
                  }}
                >
                  <span>
                    <small>CH {ch}</small>
                    {analysis
                      ? "Audio " + ch
                      : ch === "A"
                        ? "Command"
                        : "Tactical"}
                  </span>
                  {audible[ch] ? <Volume2 /> : <VolumeX />}
                </button>
                <svg
                  className="waveform"
                  viewBox="0 0 1200 50"
                  preserveAspectRatio="none"
                  aria-hidden
                >
                  <path
                    d={waves[ch]}
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            ))}
            <div className="guide">
              {mayday && (
                <div className="pin" style={{ left: pct(mayday.start) }}>
                  <span
                    style={
                      mayday.start > length * 0.7 ? { right: 0 } : undefined
                    }
                  >
                    <Flag />
                    Mayday
                  </span>
                </div>
              )}
              <div className="needle" style={{ left: pct(now) }} />
              <input
                aria-label="Replay position"
                aria-valuetext={fmt(now)}
                type="range"
                min="0"
                max={length}
                step="0.05"
                value={now}
                onChange={(e) => seek(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="controls">
            <div className="transport">
              <button
                aria-label="Back five seconds"
                onClick={() => seek(now - 5)}
              >
                <RotateCcw />
                <small>5</small>
              </button>
              <button
                className="play"
                aria-label={playing ? "Pause" : "Play"}
                onClick={toggle}
              >
                {playing ? (
                  <Pause fill="currentColor" />
                ) : (
                  <Play fill="currentColor" />
                )}
              </button>
              <button
                aria-label="Forward five seconds"
                onClick={() => seek(now + 5)}
              >
                <RotateCw />
                <small>5</small>
              </button>
            </div>
            <div className="clock">
              {fmt(now)}
              <span> / {fmt(length)}</span>
            </div>
            <label className="speed">
              <select
                aria-label="Playback speed"
                value={speed}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  pace(v);
                  if (playing)
                    start(
                      now,
                      v,
                      events.find((x) => x.id === clip),
                    );
                }}
              >
                {[0.75, 1, 1.25, 1.5, 2].map((v) => (
                  <option key={v} value={v}>
                    {v}×
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
            {mayday && (
              <button
                className="jump"
                aria-label="Jump to Mayday"
                title="Jump to Mayday"
                onClick={() => {
                  mute({ A: true, B: true });
                  start(Math.max(0, mayday.start - 0.45));
                  if (player.current)
                    for (const c of channels)
                      player.current.volume[c].gain.value = 0.85;
                }}
              >
                <Flag />
                Jump to Mayday
              </button>
            )}
          </div>
        </section>
        <div className="reviewtools">
          {!analysis && (
            <button
              onClick={() => {
                stop();
                setChallenge(true);
                window.scrollTo(0, 0);
              }}
            >
              <Headphones />
              Listening challenge
            </button>
          )}
          <Sessions
            title={title + (analysis ? "" : " · " + choices[branch])}
            stop={stop}
            snapshot={snapshot}
            onLoad={restore}
          />
          <button
            onClick={() => {
              const el = document.getElementById(
                "reconstruct",
              ) as HTMLDetailsElement;
              el.open = true;
              el.scrollIntoView({ block: "start" });
            }}
          >
            <Activity />
            Debrief{" "}
            {flags.length > 0 && <span className="count">{flags.length}</span>}
          </button>
          <label>
            Review interval{" "}
            <select
              aria-label="Review interval"
              value={interval}
              onChange={(e) => setIntervalSeconds(Number(e.target.value))}
            >
              {[5, 10, 15, 30, 60].map((n) => (
                <option key={n} value={n}>
                  {n} s
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="columns">
          <section className="panel transcript">
            <div className="bar">
              <AudioLines />
              <h2>Transmissions</h2>
              <span className="count">{visible.length}</span>
              <label className="select">
                <ListFilter />
                <select
                  value={filter}
                  aria-label="Filter transmissions"
                  onChange={(e) => show(e.target.value)}
                >
                  <option value="All">All channels</option>
                  <option value="A">
                    {analysis ? "Channel A" : "Command"}
                  </option>
                  {channels.length === 2 && (
                    <option value="B">
                      {analysis ? "Channel B" : "Tactical"}
                    </option>
                  )}
                </select>
                <ChevronDown />
              </label>
            </div>
            <div className="log">
              {visible.map((e) => {
                const active =
                  now >= e.start &&
                  now < e.end &&
                  playing &&
                  (clip ? clip === e.id : audible[e.channel]);
                return (
                  <div className="entry" key={e.id}>
                    <button
                      className={
                        "row ch" +
                        e.channel +
                        (active ? " active" : "") +
                        (e.kind === "mayday" ? " distress" : "")
                      }
                      onClick={() => listen(e)}
                      aria-label={"Play " + e.from + " at " + fmt(e.start)}
                    >
                      <span className="stamp">{fmt(e.start)}</span>
                      <span className="letter">{e.channel}</span>
                      <span className="speech">
                        <strong>{e.from}</strong>
                        {e.kind !== "info" && (
                          <em className={e.kind}>{labels[e.kind]}</em>
                        )}
                        <span>{e.text || "Untranscribed audio"}</span>
                        {e.text !== original(e) && <small>Corrected</small>}
                      </span>
                      <span className="tiny">
                        {clip === e.id ? <Pause /> : <Play />}
                      </span>
                    </button>
                    {analysis && (
                      <button
                        className="edit"
                        aria-label={"Correct transcript at " + fmt(e.start)}
                        onClick={() => {
                          stop();
                          edit(e);
                          editor.current?.showModal();
                        }}
                      >
                        <Pencil />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
          <section className="panel review">
            <div className="bar">
              <Activity />
              <h2>Call review</h2>
              <button
                role="switch"
                aria-checked={follow}
                className="follow"
                onClick={() => track(!follow)}
              >
                <span />
                Follow playhead
              </button>
            </div>
            {analysis?.warnings.some((w) =>
              /unprocessed|missing|silence|no detectable speech/.test(w),
            ) && (
              <div className="coverage">
                Check recording coverage before interpreting missing replies.
              </div>
            )}
            {calls.length > 0 && (
              <div className="debrief">
                <div>{overview}</div>
                {nextCall && (
                  <button onClick={() => listen(nextCall)}>
                    <Play /> Review first · {fmt(nextCall.start)} ·{" "}
                    {labels[nextCall.kind]} from {nextCall.from}
                  </button>
                )}
              </div>
            )}
            <div className="findings">
              {calls.length === 0 && (
                <p className="empty">
                  {analysis
                    ? "No requests or Maydays identified in this interval. Check the transcript for missed calls."
                    : "No completed requests or Maydays yet. Play the drill to follow the calls."}
                </p>
              )}
              {calls.map((c) => {
                const e = c.event,
                  urgent = e.kind === "mayday";
                const reviewed =
                  c.status === "confirmed" || c.status === "rejected";
                const ack =
                  c.reply ??
                  events.find(
                    (r) =>
                      r.kind === "ack" &&
                      r.start > e.end &&
                      r.end <= cutoff &&
                      (r.from === e.to || r.from === "Unknown"),
                  );
                const alternatives = events.filter(
                  (r) =>
                    r.kind === "ack" &&
                    r.end <= cutoff &&
                    matches(e, r) &&
                    r.id !== c.reply?.id &&
                    !calls.some(
                      (other) =>
                        other.status === "confirmed" &&
                        other.reply?.id === r.id,
                    ),
                );
                return (
                  <article key={e.id} className={urgent ? "urgent" : ""}>
                    <div className="calltitle">
                      {urgent ? <TriangleAlert /> : <Radio />}
                      <h3>
                        {e.from} ·{" "}
                        {urgent
                          ? "Mayday"
                          : analysis
                            ? "Request"
                            : "Line request"}
                      </h3>
                      <span className={"status " + c.status}>
                        {names[c.status]}
                      </span>
                    </div>
                    <p>
                      {c.status === "open" &&
                      e.from !== "Unknown" &&
                      ack?.to &&
                      ack.to !== e.from &&
                      ack.from !== "Unknown"
                        ? ack.from +
                          " addressed " +
                          ack.to +
                          ". No matching reply to " +
                          e.from +
                          " was detected."
                        : e.from === "Unknown"
                          ? "Caller unknown. Listen to the call and correct the transcript before matching."
                          : c.reason}{" "}
                      {e.assumed && `Assumed recipient is ${e.to}.`}
                    </p>
                    {c.status !== "confirmed" && (
                      <small className="elapsed">
                        Checked {channels.join(" + ")} · {fmt(e.end)} to{" "}
                        {fmt(cutoff)} · {(cutoff - e.end).toFixed(1)} s
                        unconfirmed
                      </small>
                    )}
                    <div className="evidence">
                      <button onClick={() => listen(e)}>
                        <Play />
                        {fmt(e.start)} Call
                      </button>
                      <button
                        onClick={() => {
                          mute({ A: true, B: true });
                          const output = (player.current ??= new Transport());
                          const t = Math.max(0, e.start - 2);
                          output.play(
                            data,
                            t,
                            speed,
                            { A: true, B: true },
                            Math.min(length, cutoff, (ack?.end ?? e.end) + 3),
                          );
                          mark(null);
                          setNow(t);
                          run(true);
                        }}
                      >
                        <Play />
                        Context
                      </button>
                      {ack && (
                        <button onClick={() => listen(ack)}>
                          <Play />
                          {fmt(ack.start)} {c.reply ? "Reply" : "Check reply"}
                        </button>
                      )}
                    </div>
                    {c.status === "suggested" && (
                      <div className="actions">
                        <button onClick={() => decide(e.id, c.reply!.id)}>
                          <Check />
                          Confirm match
                        </button>
                        <button onClick={() => decide(e.id, null)}>
                          <X />
                          Reject
                        </button>
                      </div>
                    )}
                    {!reviewed && alternatives.length > 0 && (
                      <details className="alternatives">
                        <summary>
                          Review compatible replies ({alternatives.length})
                        </summary>
                        {alternatives.map((r) => (
                          <div key={r.id} className="actions">
                            <button onClick={() => listen(r)}>
                              <Play />
                              {r.channel} · {fmt(r.start)}
                            </button>
                            <button onClick={() => decide(e.id, r.id)}>
                              Confirm this reply
                            </button>
                          </div>
                        ))}
                      </details>
                    )}
                    {reviewed && (
                      <div className="actions">
                        <button onClick={() => decide(e.id, undefined)}>
                          <Undo2 />
                          Undo review
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
            <div className="note">
              <FileText />
              {follow ? "Review through " + fmt(now) : "Full review"} ·{" "}
              {analysis
                ? "Machine transcript"
                : "Annotated training transcript"}
            </div>
          </section>
        </div>
        <details className="panel units roster">
          <summary>
            Unit board{" "}
            <span className="count">
              {units.filter((u) => u.last).length} heard
            </span>{" "}
            <small>
              {follow ? "Through " + fmt(cutoff) : "Full recording"}
            </small>
          </summary>
          <div className="unitbody">
            <label>
              Exercise roster{" "}
              <input
                aria-label="Exercise roster"
                placeholder="Truck 4, Engine 3, Rescue 1"
                maxLength={350}
                value={roster}
                onChange={(e) => setRoster(e.target.value)}
              />
            </label>
            <p>
              Enter comma-separated unit names to check for personnel
              accountability reports (PAR). Verify each clip. Silence and
              reported PAR do not establish crew safety.
            </p>
            <div className="unitgrid">
              {units.map((u) => (
                <div className="unit" key={u.name}>
                  <strong>{u.name}</strong>
                  {u.last ? (
                    <button onClick={() => listen(u.last!)}>
                      <Play />
                      Last heard · {u.last.channel} {fmt(u.last.start)}
                    </button>
                  ) : (
                    <span>No transmission detected</span>
                  )}
                  {u.detail && (
                    <button
                      className="quote"
                      onClick={() => listen(u.detail!.clip)}
                    >
                      <Play />“{u.detail.text}” · {fmt(u.detail.clip.start)}
                    </button>
                  )}
                  {u.parMention && u.parMention.id !== u.par?.id ? (
                    <button onClick={() => listen(u.parMention!)}>
                      <Play />
                      Review PAR wording · {fmt(u.parMention.start)}
                    </button>
                  ) : u.par ? (
                    <button onClick={() => listen(u.par!)}>
                      <Play />
                      Check PAR · {fmt(u.par.start)}
                    </button>
                  ) : u.listed ? (
                    <span>No explicit PAR detected</span>
                  ) : null}
                </div>
              ))}
            </div>
            {!units.length && (
              <p>No identified senders through {fmt(cutoff)}.</p>
            )}
          </div>
        </details>
        <details id="reconstruct" className="panel units reconstruction">
          <summary>
            Incident reconstruction{" "}
            <span className="count">{flags.length} flags</span>
            <small>{fmt(cutoff)}</small>
          </summary>
          <div className="unitbody">
            <p>
              Review interval {interval} s · An instructor preference for this
              exercise. Verify changing reports against the clips.
            </p>
            {analysis?.warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
            {flags.map((f, i) => (
              <div className="flagrow" key={i}>
                <b>{f.kind}</b> {f.message}
                {f.ids.map((id) => (
                  <button key={id} onClick={() => listen(byId(id))}>
                    <Play />
                    {byId(id).channel} {fmt(byId(id).start)}
                  </button>
                ))}
              </div>
            ))}
            <div className="chronology">
              {completed.map((e) => {
                const c = calls.find((c) => c.event.id === e.id);
                return (
                  <div key={e.id}>
                    <button onClick={() => listen(e)}>
                      <Play />
                      {fmt(e.start)} · {e.channel}
                    </button>
                    <strong>{e.from}</strong>
                    <span>{e.text || "Untranscribed"}</span>
                    {c && <b>{names[c.status]}</b>}
                  </div>
                );
              })}
            </div>
            <button className="primary" onClick={() => exportReview(true)}>
              <ArrowDownToLine />
              Download playable report
            </button>
            <p>
              Includes channel audio through {fmt(cutoff)} and completed clips.
              Keep this file private.
            </p>
            <h3>Reviewer history</h3>
            {history
              .filter((h) => h.at <= cutoff && byId(h.id).end <= cutoff)
              .map((h, i) => (
                <p key={i}>
                  <button onClick={() => listen(byId(h.id))}>
                    {fmt(byId(h.id).start)} · {byId(h.id).from}
                  </button>{" "}
                  {h.action}{" "}
                  {h.reply && (
                    <button onClick={() => listen(byId(h.reply!))}>
                      Play reply
                    </button>
                  )}{" "}
                  · {new Date(h.when).toLocaleTimeString()}
                </p>
              ))}
            {!history.length && <p>No instructor decisions yet.</p>}
            {follow ? (
              <p>
                Turn off Follow playhead to see full-session notes and AI
                review.
              </p>
            ) : (
              <>
                <label>
                  Instructor notes
                  <textarea
                    placeholder="What should the crew replay or discuss?"
                    value={notes}
                    onChange={(e) => patch({ notes: e.target.value })}
                    maxLength={4000}
                  />
                </label>
                <Assist
                  key={scope + revision}
                  events={events}
                  calls={calls}
                  warnings={analysis?.warnings ?? []}
                  results={ai}
                  save={(ai) => patch({ ai })}
                  listen={listen}
                />
              </>
            )}
          </div>
        </details>
        <footer>
          Training use only · Results describe the supplied recordings. Save a
          snapshot in Sessions before leaving or reloading.
        </footer>
      </main>
      {importing && (
        <ImportAudio
          drill={recordings[branch]}
          label={choices[branch]}
          close={() => setImport(false)}
          finish={switchAudio}
        />
      )}
      <dialog ref={editor} className="import" onCancel={() => edit(undefined)}>
        {editing && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              correct(String(new FormData(e.currentTarget).get("text")).trim());
            }}
          >
            <button
              type="button"
              className="close"
              aria-label="Cancel"
              onClick={() => {
                editor.current?.close();
                edit(undefined);
              }}
            >
              <X />
            </button>
            <h2>Correct transcript</h2>
            <p>
              Channel {editing.channel} · {fmt(editing.start)} –{" "}
              {fmt(editing.end)}
            </p>
            <textarea
              autoFocus
              aria-label="Transcript"
              name="text"
              maxLength={500}
              required
              defaultValue={editing.text}
            />
            <p>
              Original recording transcript ·{" "}
              {original(editing) || "No words recognized"}
            </p>
            <p>
              Changing the transcript reruns matching and resets decisions
              linked to this clip.
            </p>
            <button className="export">Save and review</button>
          </form>
        )}
      </dialog>
      <dialog ref={about}>
        <button
          className="close"
          aria-label="Close"
          onClick={() => about.current?.close()}
        >
          <X />
        </button>
        <h2>Which call got an answer?</h2>
        <p>
          Listen to the two channels together. At 00:11, Truck 4 calls a Mayday.
          Change who Command answers at 00:16 to compare three outcomes.
        </p>
        <p>
          The transcript rows and evidence buttons play isolated clips. Use the
          speaker icons to isolate a whole channel. Follow playhead limits
          findings to completed transmissions. The log and board follow the same
          cutoff.
        </p>
        <p>
          The drill uses synthesized voices and annotations. The local server
          can also transcribe recordings with Zipformer. Matching uses unit
          names, direction and timing. A default Mayday recipient is an
          assumption. Always check the original audio. Training only.
        </p>
        <button className="export" onClick={() => about.current?.close()}>
          Back to drill
        </button>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
