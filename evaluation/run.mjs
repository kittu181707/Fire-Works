import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sherpa from "sherpa-onnx-node";
import { extract } from "../src/extract.ts";
import { review } from "../src/review.ts";
import { transcribe } from "../server/transcribe.mjs";
import exercises from "./exercises.json" with { type: "json" };
const dir = mkdtempSync(join(tmpdir(), "overhear-evaluation-"));
let seed = 2217;
const rand = () =>
  ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1;
const results = [];
try {
  execFileSync(
    "powershell.exe",
    ["-NoProfile", "-File", "evaluation/render.ps1", dir],
    { stdio: "inherit" },
  );
  for (const [name, noise, rows, expected] of exercises) {
    const tracks = {
      A: new Float32Array(22050 * 19),
      B: new Float32Array(22050 * 19),
    };
    for (const track of Object.values(tracks))
      for (let i = 0; i < track.length; i++) track[i] = noise * rand();
    rows.forEach(([start, ch], i) => {
      const wav = sherpa.readWave(join(dir, name + "-" + i + ".wav"));
      if (wav.sampleRate !== 22050) throw Error("Unexpected rate");
      wav.samples.forEach((x, j) => {
        tracks[ch][Math.round(start * 22050) + j] += x;
      });
    });
    const begin = performance.now();
    const events = Object.entries(tracks).flatMap(([ch, pcm]) =>
      transcribe(pcm).map((s, i) => extract(s, ch, i, "Command")),
    );
    const calls = review(events, 19);
    const elapsed = Math.round(performance.now() - begin);
    const truth = rows.flatMap((r, i) => (r[3] ? [i] : []));
    const used = new Set();
    const mapped = new Map(
      calls.map((c) => {
        const e = c.event;
        const id = truth.find(
          (i) =>
            !used.has(i) &&
            rows[i][1] === e.channel &&
            rows[i][3] === e.kind &&
            rows[i][4] === e.from &&
            Math.abs(rows[i][0] - e.start) < 1,
        );
        if (id !== undefined) used.add(id);
        return [c, id ?? "unmatched"];
      }),
    );
    const nearest = [],
      proposed = [];
    function add(arr, c, ack) {
      const index = mapped.get(c);
      const origin = rows.findIndex(
        (r) =>
          !r[3] &&
          r[1] === ack.channel &&
          Math.abs(r[0] - ack.start) < 1 &&
          /cop/i.test(r[2]),
      );
      arr.push({
        call: index,
        ack: origin,
        correct:
          expected !== null && index === expected && origin === rows.length - 1,
      });
    }
    for (const ack of events.filter((e) => e.kind === "ack")) {
      const c = calls
        .filter((c) => c.event.end < ack.start)
        .sort((a, b) => b.event.end - a.event.end)[0];
      if (c) add(nearest, c, ack);
    }
    for (const c of calls) if (c.reply) add(proposed, c, c.reply);
    const labeled = rows.map(([start, channel, text], i) =>
      extract(
        {
          start,
          end:
            start +
            sherpa.readWave(join(dir, name + "-" + i + ".wav")).samples.length /
              22050,
          text,
        },
        channel,
        i,
        "Command",
      ),
    );
    const referenceProposals = review(labeled, 19)
      .filter((c) => c.reply)
      .map((c) => labeled.indexOf(c.event));
    results.push({
      name,
      expected,
      truth,
      referenceProposals,
      missed: truth.filter((i) => !used.has(i)),
      extra: calls.length - used.size,
      unresolved: calls.filter((c) => !c.reply).length,
      nearest,
      proposed,
      elapsed,
      events,
    });
  }
  writeFileSync(
    "evaluation/results.json",
    JSON.stringify(results, null, 2) + "\n",
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
