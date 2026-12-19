import type { Event } from "./review";
import type { Mix, Channel } from "./audio";
function wav(track: AudioBuffer, start: number, end: number) {
  const pcm = track
    .getChannelData(0)
    .subarray(
      Math.floor(start * track.sampleRate),
      Math.floor(end * track.sampleRate),
    );
  const bytes = new Uint8Array(44 + pcm.length * 2),
    v = new DataView(bytes.buffer);
  for (const [offset, str] of [
    [0, "RIFF"],
    [8, "WAVEfmt "],
    [36, "data"],
  ] as const)
    bytes.set(new TextEncoder().encode(str), offset);
  for (const [offset, n] of [
    [4, bytes.length - 8],
    [16, 16],
    [24, track.sampleRate],
    [28, track.sampleRate * 2],
    [40, pcm.length * 2],
  ])
    v.setUint32(offset, n, true);
  for (const [offset, n] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    v.setUint16(offset, n, true);
  pcm.forEach((x, i) =>
    v.setInt16(
      44 + i * 2,
      Math.round(Math.min(1, Math.max(-1, x)) * 32767),
      true,
    ),
  );
  let binary = "";
  for (let i = 0; i < bytes.length; i += 16384)
    binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return "data:audio/wav;base64," + btoa(binary);
}
function escape(s: string) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
export function report(
  lines: string[],
  events: Event[],
  tracks: Mix["tracks"],
  channels: Channel[],
  cutoff: number,
) {
  const audio = (ch: Channel, start: number, end: number) =>
    '<audio aria-label="Channel ' +
    ch +
    " at " +
    start.toFixed(1) +
    ' seconds" controls preload="none" src="' +
    wav(tracks[ch], start, end) +
    '"></audio>';
  const clips = new Map(
    events.filter((e) => e.end <= cutoff).map((e) => [e.id, e]),
  );
  const html = lines
    .map((line) => {
      const tag = line.match(/^- <a id="tx-([a-zA-Z0-9_-]+)"><\/a>/);
      const clip = tag && clips.get(tag[1]);
      if (clip)
        return (
          '<article id="tx-' +
          clip.id +
          '"><p>' +
          escape(line.slice(tag[0].length)) +
          "</p>" +
          audio(clip.channel, clip.start, clip.end) +
          "</article>"
        );
      if (line.startsWith("# "))
        return "<h1>" + escape(line.slice(2)) + "</h1>";
      if (line.startsWith("## "))
        return "<h2>" + escape(line.slice(3)) + "</h2>";
      const body = escape(line.replace(/^- /, "")).replace(
        /\[([AB] \d+:\d+)\]\(#tx-([a-zA-Z0-9_-]+)\)/g,
        (all, label, id) =>
          clips.has(id) ? '<a href="#tx-' + id + '">' + label + "</a>" : all,
      );
      return body ? "<p>" + body + "</p>" : "";
    })
    .join("\n");
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; media-src data:; style-src \'unsafe-inline\'"><title>Overhear · Training review</title><style>body{max-width:820px;margin:auto;padding:4vw;font:16px/1.6 system-ui;color:#202641;overflow-wrap:anywhere}a{color:#5339b9;font-weight:600}h1{letter-spacing:-.04em;line-height:1.12}h2{font-size:19px;margin-top:2em;border-top:1px solid #ddd;padding-top:16px}article{border-radius:12px;background:#f5f6fb;padding:2px 18px 12px;margin-bottom:12px}article:target{outline:3px solid #7155e8}audio{width:100%;height:42px}small{letter-spacing:.08em;color:#5237b8}</style><body><small>OVERHEAR · PRIVATE TRAINING AUDIO</small>' +
    html +
    "<h2>Channel recordings through " +
    cutoff.toFixed(1) +
    " s</h2>" +
    channels
      .map(
        (ch) =>
          "<p>Channel " +
          ch +
          "</p>" +
          (cutoff > 0 ? audio(ch, 0, cutoff) : ""),
      )
      .join("") +
    "</body></html>"
  );
}
