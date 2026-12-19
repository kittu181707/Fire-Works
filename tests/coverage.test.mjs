import test from "node:test";
import assert from "node:assert/strict";
import { flatIntervals } from "../src/coverage.ts";
test("possible coverage gaps retain shifted timestamps and include trailing silence", () => {
  const audio = new Float32Array(130).fill(0.1);
  audio.fill(0, 0, 9);
  audio.fill(0, 20, 60);
  audio.fill(0, 80);
  assert.deepEqual(flatIntervals(audio, 10, 2), [
    { start: 4, end: 8 },
    { start: 10, end: 15 },
  ]);
});
