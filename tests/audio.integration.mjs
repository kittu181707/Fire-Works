import test from "node:test";
import assert from "node:assert/strict";
import sherpa from "sherpa-onnx-node";
import { transcribe } from "../server/transcribe.mjs";
import { extract } from "../src/extract.ts";
import { review } from "../src/review.ts";
import rows from "../src/drill.json" with { type: "json" };
function track(ch, branch) {
  const track = new Float32Array(25 * 22050);
  for (const row of rows.filter(
    (e) => e.channel === ch && (!e.branch || e.branch === branch),
  )) {
    const sound = sherpa.readWave("public/voices/" + row.id + ".wav");
    let low = 0,
      high = 0;
    const samples = sound.samples.map((x) => {
      low += 0.075 * (x - low);
      high += 0.58 * (x - low - high);
      return Math.tanh(5 * high) * 0.57;
    });
    track.set(samples, Math.round(row.start * 22050));
  }
  return transcribe(track).map((part, i) => extract(part, ch, i, "Command"));
}
test("full PCM channels, three replies and silence", () => {
  assert.deepEqual(transcribe(new Float32Array(22050)), []);
  const tactical = track("B");
  const results = {};
  for (const branch of ["line", "truck", "bare"]) {
    const command = track("A", branch);
    const calls = review([...command, ...tactical], 25);
    console.log(
      branch,
      calls.map((c) => [c.event.text, c.status, c.reply?.text]),
    );
    results[branch] = calls.map((c) => [c.event.from, c.status]);
  }
  assert.deepEqual(results, {
    line: [
      ["Engine 3", "suggested"],
      ["Truck 4", "open"],
    ],
    truck: [
      ["Engine 3", "open"],
      ["Truck 4", "suggested"],
    ],
    bare: [
      ["Engine 3", "uncertain"],
      ["Truck 4", "uncertain"],
    ],
  });
});
