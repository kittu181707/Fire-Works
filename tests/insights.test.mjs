import test from "node:test";
import assert from "node:assert/strict";
import { insights } from "../src/insights.ts";
import { review } from "../src/review.ts";
import { extract } from "../src/extract.ts";
import { unitBoard } from "../src/units.ts";
const clip = (text, start) =>
  extract({ text, start, end: start + 1 }, "A", start, "Command");
test("changed reports cite both clips only after the second one ends", () => {
  for (const [a, b] of [
    ["water supply established", "water supply lost"],
    ["has PAR", "has no PAR"],
    ["we are on the first floor", "we are on the second floor"],
  ]) {
    const events = [clip("Truck four " + a, 1), clip("Truck four " + b, 3)];
    assert.deepEqual(insights(events, [], 3.9, 5), []);
    assert.deepEqual(insights(events, [], 4, 5)[0].ids, ["A-1", "A-3"]);
    assert.deepEqual(
      insights([events[0], clip("Engine 5 " + b, 3)], [], 4, 5),
      [],
    );
  }
});
test("interval starts at call end and follows rewind", () => {
  const events = [clip("Mayday truck four", 1)];
  assert.equal(insights(events, review(events, 7), 7, 5).length, 0);
  assert.equal(insights(events, review(events, 8), 8, 5)[0].kind, "interval");
});
test("a water line reply cannot resolve the same unit's distress call", () => {
  const calls = review(
    [
      clip("Mayday truck four", 1),
      clip("Command copies truck four your water supply is established", 4),
    ],
    9,
  );
  assert.equal(calls[0].status, "open");
});
test("last explicit assignment links to the clip and later PAR denial is visible", () => {
  const [unit] = unitBoard(
    [
      clip("Truck four now at the loading dock", 0),
      clip("Truck four has PAR", 3),
      clip("Truck four has no PAR", 5),
    ],
    8,
    [],
  );
  assert.equal(unit.detail.clip.id, "A-0");
  assert.equal(unit.parMention.id, "A-5");
  assert.equal(unit.par.id, "A-3");
});
