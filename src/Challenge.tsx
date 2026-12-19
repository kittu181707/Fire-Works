import { useState, useMemo, useRef, useEffect } from "react";
import {
  ArrowRight,
  Play,
  Pause,
  Headphones,
  RotateCcw,
  Radio,
} from "lucide-react";
import { Transport, waveform, type Mix, type Branch } from "./audio";

const options = {
  line: "Engine 3",
  truck: "Truck 4",
  bare: "Impossible to determine",
};
export function Challenge({
  recordings,
  exit,
}: {
  recordings: Record<Branch, Mix>;
  exit: (b: Branch) => void;
}) {
  const [branch, choose] = useState<Branch>("line");
  const [answer, pick] = useState<Branch>();
  const [caption, show] = useState(false);
  const [now, seek] = useState(0);
  const [playing, set] = useState(false);
  const [ready, allow] = useState(false);
  const audio = useRef<Transport | null>(null);
  const data = recordings[branch];
  const waves = useMemo(
    () => [waveform(data.tracks.A), waveform(data.tracks.B)],
    [data],
  );
  const reply = data.events.find((e) => e.id === branch)!;
  const caller = data.events.find(
    (e) => e.id === (branch === "line" ? "water" : "distress"),
  )!;
  const stop = () => {
    audio.current?.halt();
    set(false);
  };
  function play(t: number, end = 25, ch?: "A" | "B") {
    const a = (audio.current ??= new Transport());
    a.play(data, t, 1, { A: ch !== "B", B: ch !== "A" }, end);
    seek(t);
    set(true);
  }
  useEffect(
    () => () => {
      audio.current?.halt();
      void audio.current?.ctx.close();
    },
    [],
  );
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const a = audio.current!,
        t = a.time();
      seek(t);
      if (t >= reply.end) allow(true);
      if (t >= a.stopAt) {
        a.halt();
        set(false);
      }
    }, 50);
    return () => clearInterval(id);
  }, [playing, reply]);
  function review() {
    stop();
    exit(branch);
  }
  function again() {
    stop();
    choose(branch === "line" ? "truck" : branch === "truck" ? "bare" : "line");
    pick(undefined);
    show(false);
    allow(false);
    seek(0);
  }
  const time = (n: number) => "00:" + String(Math.floor(n)).padStart(2, "0");
  return (
    <div className="quiz">
      <header>
        <div className="shell nav">
          <div className="brand">
            <img src="/mark.svg" alt="" />
            Overhear
          </div>
          <span className="navline" />
          <div className="workspace">
            <Headphones />
            Listening challenge
          </div>
          <button className="skip" onClick={review}>
            Open workspace <ArrowRight />
          </button>
        </div>
      </header>
      <main>
        <div className="eyebrow">
          <span /> MILLBROOK WAREHOUSE <b>/</b> TRAINING DRILL
        </div>
        <h1>Did anyone answer the Mayday?</h1>
        <p>
          Two units call Command. One reply comes back. Listen for the name in
          the reply.
        </p>
        <section className="qdeck" aria-label="Two-channel recording">
          <div className="qmeta">
            <span>
              <Radio /> Two channels · Synthetic audio
            </span>
            <strong>{time(now)} / 00:25</strong>
          </div>
          {waves.map((d, i) => (
            <div key={i} className="qlane">
              <b>{i ? "B · Tactical" : "A · Command"}</b>
              <div>
                <svg
                  viewBox="0 0 1200 50"
                  preserveAspectRatio="none"
                  aria-hidden
                >
                  <path d={d} stroke="currentColor" strokeWidth="2.3" />
                </svg>
                <i style={{ left: now * 4 + "%" }} />
              </div>
            </div>
          ))}
          <div className="qcontrols">
            <button
              onClick={() =>
                playing ? stop() : play(now >= 25 || answer || ready ? 0 : now)
              }
            >
              {playing ? (
                <>
                  <Pause />
                  Pause
                </>
              ) : now === 0 ? (
                <>
                  <Play />
                  Play drill
                </>
              ) : ready ? (
                <>
                  <RotateCcw />
                  Replay drill
                </>
              ) : (
                <>
                  <Play />
                  Resume
                </>
              )}
            </button>
            <button
              aria-expanded={caption}
              onClick={() => {
                show(!caption);
                allow(true);
              }}
            >
              {caption ? "Hide" : "Read"} transcript
            </button>
          </div>
          {caption && (
            <div className="qtext">
              {data.events.map((e) => (
                <p key={e.id}>
                  <b>
                    {time(e.start)} · {e.channel}
                  </b>{" "}
                  {e.text}
                </p>
              ))}
            </div>
          )}
        </section>
        <section className="qanswer" aria-live="polite">
          {!answer ? (
            <>
              <h2>Who does Command acknowledge?</h2>
              <div className="qchoices">
                {(Object.keys(options) as Branch[]).map((k) => (
                  <button
                    key={k}
                    disabled={!ready}
                    onClick={() => {
                      stop();
                      pick(k);
                    }}
                  >
                    {options[k]}
                  </button>
                ))}
              </div>
              <small>
                {ready
                  ? "Choose an answer to compare the two clips."
                  : "Choices unlock after the reply. You can also read the transcript."}
              </small>
            </>
          ) : (
            <>
              <h2>
                {answer === branch ? "Correct. " : "Listen again. "}
                {branch === "line"
                  ? "Truck 4’s Mayday stays open."
                  : branch === "truck"
                    ? "Command names Truck 4."
                    : "“Copy” alone is ambiguous."}
              </h2>
              <p>
                {branch === "line"
                  ? "Command promises the line Engine 3 requested. The Mayday happened more recently, but the reply names a different crew."
                  : branch === "truck"
                    ? "The reply names Truck 4 and mentions the Mayday. Engine 3’s request still needs review."
                    : "Neither unit is named. There is no basis for choosing which call the reply answers."}
              </p>
              <div className="qpair">
                {[caller, reply]
                  .map((e, i) => (
                    <button
                      key={e.id}
                      onClick={() => play(e.start, e.end, e.channel)}
                    >
                      <b>
                        <Play />
                        {time(e.start)} · {i ? "Command" : e.from}
                      </b>
                      {e.text}
                    </button>
                  ))
                  .reduce<React.ReactNode[]>(
                    (all, b, i) =>
                      i
                        ? [
                            ...all,
                            <span key="link">
                              {branch === "bare" ? "?" : <ArrowRight />}
                            </span>,
                            b,
                          ]
                        : [b],
                    [],
                  )}
              </div>
              <div className="qnext">
                <button onClick={review}>
                  Review all calls <ArrowRight />
                </button>
                <button onClick={again}>
                  <RotateCcw />
                  Try another reply
                </button>
              </div>
            </>
          )}
        </section>
        <footer>
          Fictional training exercise · Annotated replay · No microphone or
          account needed
        </footer>
      </main>
    </div>
  );
}
