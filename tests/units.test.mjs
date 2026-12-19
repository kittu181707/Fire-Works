import test from "node:test";
import assert from "node:assert/strict";
import { unitBoard } from "../src/units.ts";
import { extract } from "../src/extract.ts";
const event = (text, end = 3) =>
  extract({ text, start: end - 1, end }, "A", end);
test("roster preserves unheard units and respects the playhead", () => {
  const rows = unitBoard(
    [
      event("Truck four we have a PAR"),
      event("Engine three to Command", 5),
      event("Copy"),
    ],
    3,
    [" Engine 3", "engine 3", " ", "Unknown"],
  );
  assert.deepEqual(
    rows.map((u) => u.name),
    ["Engine 3", "Truck 4"],
  );
  assert.equal(rows[0].last, null);
  assert.equal(rows[1].par.end, 3);
});
test("latest transmission and possible PAR have independent evidence", () => {
  const [u] = unitBoard(
    [event("Truck four moving", 8), event("Truck four has PAR", 3)],
    10,
    [],
  );
  assert.equal(u.last.end, 8);
  assert.equal(u.par.end, 3);
});
test("never infer PAR from fragments, denials or requests", () => {
  for (const text of [
    "Truck 4 has no PAR",
    "Truck 4 has PAR?",
    "Truck 4 request PAR",
    "Truck 4 has parts",
    "Truck 4 PAR",
    "Truck 4 has PAR but missing one",
  ])
    assert.equal(unitBoard([event(text)], 9, [])[0].par, null);
});
