import sherpa from "sherpa-onnx-node";
import rows from "../src/drill.json" with { type: "json" };
import { transcribe } from "../server/transcribe.mjs";
import { review } from "../src/review.ts";
import { extract } from "../src/extract.ts";
import { writeFileSync } from "node:fs";
const rate = 22050;
function track(channel, variant) {
  const pcm = new Float32Array(rate * 25);
  for (const e of rows.filter(
    (r) => r.channel === channel && (!r.branch || r.branch === variant),
  )) {
    const clip = sherpa.readWave("public/voices/" + e.id + ".wav");
    let low = 0,
      high = 0;
    pcm.set(
      clip.samples.map((x) => {
        low += 0.075 * (x - low);
        high += 0.58 * (x - low - high);
        return Math.tanh(5 * high) * 0.57;
      }),
      Math.round(e.start * rate),
    );
  }
  return pcm;
}
const trials = [];
for (const [variant, expected] of [
  ["line", "Engine 3"],
  ["truck", "Truck 4"],
  ["bare", null],
  ["dropout", null],
]) {
  const a = track("A", variant === "dropout" ? "truck" : variant),
    b = track("B", variant);
  if (variant === "dropout") a.fill(0, rate * 16);
  const started = performance.now();
  const events = [a, b].flatMap((audio, i) =>
    transcribe(audio).map((s, j) => extract(s, i ? "B" : "A", j, "Command")),
  );
  const calls = review(events, 25);
  const elapsed = Math.round(performance.now() - started);
  const maydays = calls.filter((c) => c.event.kind === "mayday");
  const hits = maydays.filter(
    (c) => c.event.from === "Truck 4" && Math.abs(c.event.start - 11.6) < 1.0,
  );
  const proposed = calls.filter((c) => c.reply).map((c) => c.event.from);
  const ack = events
    .filter((e) => e.kind === "ack")
    .sort((x, y) => x.start - y.start)[0];
  const nearest = ack
    ? calls
        .filter((c) => c.event.end < ack.start)
        .sort((a, b) => b.event.end - a.event.end)[0]?.event.from
    : null;
  trials.push({
    variant,
    expected,
    nearest: nearest ?? null,
    proposed,
    wrong: proposed.filter((x) => x !== expected).length,
    maydayHit: hits.length > 0,
    falseAlerts: maydays.length - Number(hits.length > 0),
    uncertain: calls.filter((c) => c.status === "uncertain").length,
    automaticConfirmations: calls.filter((c) => c.status === "confirmed")
      .length,
    batchMs: elapsed,
  });
}
const times = trials.map((t) => t.batchMs).sort((a, b) => a - b);
const report = {
  scope:
    "Four synthetic 25 s variants reuse the same Mayday. Single CPU process, sequential channel decoding. Batch duration includes extraction and matching. No live or field accuracy claim.",
  platform: process.platform + " " + process.arch,
  node: process.version,
  trials,
  medianBatchMs: (times[1] + times[2]) / 2,
  slowestBatchMs: times.at(-1),
};
writeFileSync("benchmark.json", JSON.stringify(report, null, 2) + "\n");
console.log(report);
