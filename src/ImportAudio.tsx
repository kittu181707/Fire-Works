import { preview, type PartialClip } from "./live";
import { extract } from "./extract";
import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  FileAudio,
  Mic,
  Square,
  X,
  LoaderCircle,
  AudioWaveform,
} from "lucide-react";
import { analyze, decodeFile, type Analysis } from "./analysis";
import type { Mix } from "./audio";

export function ImportAudio({
  drill,
  label,
  finish,
  close,
}: {
  drill: Mix;
  label: string;
  finish: (data: Analysis) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [source, select] = useState<"Drill" | "Files" | "Microphone">("Drill");
  const [offset, setOffset] = useState("0");
  const [files, choose] = useState<(File | undefined)[]>([]);
  const [target, setTarget] = useState("Command");
  const [recording, setRecording] = useState(false),
    [waiting, setWaiting] = useState(false),
    [seconds, tick] = useState(0);
  const [take, save] = useState<Blob>();
  const [status, setStatus] = useState(""),
    [error, fail] = useState("");
  const listener = useRef<AbortController | null>(null);
  const [partials, show] = useState<PartialClip[]>([]);
  const [offline, setOffline] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const abort = useRef(new AbortController());
  const busy = !!status || recording || waiting;
  useEffect(() => {
    dialog.current?.showModal();
    return () => {
      abort.current.abort();
      listener.current?.abort();
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);
  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);
  useEffect(() => {
    if (seconds >= 88 && recorder.current?.state === "recording")
      recorder.current.stop();
  }, [seconds]);
  async function record() {
    let stream: MediaStream | undefined;
    fail("");
    setWaiting(true);
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (abort.current.signal.aborted) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const mic = new MediaRecorder(stream),
        chunks: Blob[] = [];
      recorder.current = mic;
      mic.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      mic.onstop = () => {
        listener.current?.abort();
        mic.stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        if (!abort.current.signal.aborted)
          save(new Blob(chunks, { type: mic.mimeType }));
      };
      mic.onerror = () => {
        fail("Recording stopped unexpectedly. Try again.");
        mic.stream.getTracks().forEach((t) => t.stop());
      };
      mic.start();
      show([]);
      setOffline(false);
      listener.current = new AbortController();
      void preview(
        stream,
        (part) =>
          show((prev) =>
            [...prev.filter((p) => p.done), ...(part.text ? [part] : [])].slice(
              -5,
            ),
          ),
        () => setOffline(true),
        listener.current.signal,
      );
      tick(0);
      save(undefined);
      setRecording(true);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      fail(
        "Microphone unavailable. Check browser permissions or choose Files.",
      );
    } finally {
      setWaiting(false);
    }
  }
  async function submit() {
    fail("");
    setStatus("Reading audio…");
    const signal = abort.current.signal;
    try {
      const buffers =
        source === "Drill"
          ? [drill.tracks.A, drill.tracks.B]
          : await Promise.all(
              (source === "Files" ? files : [take])
                .filter((b): b is Blob => !!b)
                .map(decodeFile),
            );
      if (signal.aborted) return;
      const title =
        source === "Drill"
          ? "Millbrook warehouse"
          : source === "Microphone"
            ? "Microphone exercise"
            : files[0]!.name.replace(/\.[^.]*$/, "").slice(0, 64) ||
              "Imported audio";
      setStatus(
        `Transcribing ${buffers.length === 1 ? "one channel" : "both channels"} locally…`,
      );
      const result = await analyze(
        buffers,
        title,
        target || null,
        signal,
        setStatus,
        source === "Files" && buffers.length === 2 ? Number(offset) : 0,
      );
      if (!signal.aborted) finish(result);
    } catch (e) {
      if (!signal.aborted) {
        abort.current.abort();
        abort.current = new AbortController();
        fail(e instanceof Error ? e.message : "Could not process recording.");
        setStatus("");
      }
    }
  }
  return (
    <dialog
      ref={dialog}
      className="import"
      onCancel={close}
      aria-labelledby="importTitle"
    >
      <button className="close" aria-label="Close" onClick={close}>
        <X />
      </button>
      <div className="eyebrow">
        <AudioWaveform /> Local speech recognition
      </div>
      <h2 id="importTitle">Analyze audio</h2>
      <p>Choose a training recording. Audio stays on this computer.</p>
      <div className="seg">
        {(["Drill", "Files", "Microphone"] as const).map((s, i) => (
          <button
            key={s}
            aria-pressed={source === s}
            disabled={busy}
            onClick={() => {
              if (s !== source) setTarget(s === "Drill" ? "Command" : "");
              select(s);
              fail("");
            }}
          >
            {[<AudioLines />, <FileAudio />, <Mic />][i]}
            {s}
          </button>
        ))}
      </div>
      <div className="sourceBox">
        {source === "Drill" ? (
          <>
            <strong>Millbrook warehouse · {label}</strong>
            <p>
              Transcribe both tracks from scratch and compare the result with
              the annotated drill.
            </p>
          </>
        ) : source === "Files" ? (
          <>
            <p>
              Up to 90 seconds each. Use a shared start or adjust channel B.
              Each file becomes one mono channel.
            </p>
            {["Channel A", "Channel B · optional"].map((name, i) => (
              <label key={i} className="file">
                {name}
                <input
                  type="file"
                  disabled={busy}
                  accept="audio/*"
                  onChange={(e) => {
                    const next = files.slice();
                    next[i] = e.target.files?.[0];
                    choose(next);
                  }}
                />
                {files[i] && <small>{files[i]?.name}</small>}
              </label>
            ))}
            {files[1] && (
              <label className="offset">
                Channel B offset in seconds
                <input
                  type="number"
                  min="-90"
                  max="90"
                  step="0.1"
                  disabled={busy}
                  value={offset}
                  onChange={(e) => setOffset(e.target.value)}
                />
                <small>
                  Positive starts B later. Negative starts B earlier.
                </small>
              </label>
            )}
          </>
        ) : (
          <>
            <p>
              Leave a second between calls. Live text is provisional. After
              stopping, transcribe the complete recording for review.
            </p>
            <button
              disabled={!!status || waiting}
              className="mic"
              onClick={() =>
                recording ? recorder.current?.stop() : void record()
              }
            >
              {recording ? (
                <>
                  <Square /> Stop · {seconds}s
                </>
              ) : (
                <>
                  <Mic />
                  {waiting
                    ? "Waiting for permission…"
                    : take
                      ? "Record again"
                      : "Start recording"}
                </>
              )}
            </button>
            {recording && (
              <div className="live" aria-live="polite">
                <strong>
                  {offline
                    ? "Live text unavailable · recording continues"
                    : "Live transcript · provisional"}
                </strong>
                {!partials.length && !offline && <p>Listening locally…</p>}
                {partials.map((p) => {
                  const kind = extract(p, "A", 0).kind;
                  return (
                    <p
                      key={p.start}
                      className={kind === "mayday" ? "alerttext" : ""}
                    >
                      <b>
                        {p.start.toFixed(1)} s ·{" "}
                        {kind === "mayday" ? "Possible Mayday" : kind}
                      </b>{" "}
                      {p.text}
                      {!p.done ? " …" : ""}
                    </p>
                  );
                })}
              </div>
            )}
            {take && <small>Recording ready · {seconds}s</small>}
          </>
        )}
      </div>
      <label className="target">
        Default recipient for an unaddressed Mayday
        <select
          disabled={busy}
          value={target}
          onChange={(e) => setTarget(e.target.value)}
        >
          <option>Command</option>
          <option>Dispatch</option>
          <option value="">Unknown</option>
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      <button
        className="export"
        disabled={
          busy ||
          (source === "Files" && !files[0]) ||
          (source === "Microphone" && !take)
        }
        onClick={submit}
      >
        {status ? (
          <>
            <LoaderCircle className="spinner" />
            {status}
          </>
        ) : (
          <>
            <AudioLines />
            Transcribe and review
          </>
        )}
      </button>
    </dialog>
  );
}
