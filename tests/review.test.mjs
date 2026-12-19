import test from "node:test";
import assert from "node:assert/strict";
import { review } from "../src/review.ts";
import rows from "../src/drill.json" with { type: "json" };
const drill = (branch) =>
  rows
    .filter((x) => !x.branch || x.branch === branch)
    .map((x) => ({ ...x, end: x.start + 2 }));
const call = (branch, id = "distress", time = 25, decisions = []) =>
  review(drill(branch), time, decisions).find((c) => c.event.id === id);
test("wrong unit does not close a Mayday", () => {
  assert.equal(call("line").status, "open");
  assert.equal(call("line", "water").reply.id, "line");
});
test("changed address changes findings across channels", () => {
  assert.equal(call("truck").reply.id, "truck");
  assert.equal(call("truck").status, "suggested");
  assert.equal(call("truck", "water").status, "open");
});
test("unaddressed copy stays unresolved", () => {
  assert.deepEqual(
    review(drill("bare"), 25).map((c) => c.status),
    ["uncertain", "uncertain"],
  );
});
test("rewind excludes replies and future decisions", () => {
  const d = [{ callId: "distress", ackId: "truck", at: 21 }];
  assert.equal(call("truck", "distress", 12, d), undefined);
  assert.equal(call("truck", "distress", 17, d).status, "open");
  assert.equal(call("truck", "distress", 20, d).status, "suggested");
  assert.equal(call("truck", "distress", 21, d).status, "confirmed");
});
test("human rejection survives replay", () => {
  assert.equal(
    call("truck", "distress", 25, [{ callId: "distress", ackId: null, at: 22 }])
      .status,
    "rejected",
  );
});
test("overlapping and duplicate open calls never get a shared automatic suggestion", () => {
  const events = drill("truck");
  const e = events.find((row) => row.id === "distress");
  events.push({ ...e, id: "twin" });
  assert.equal(
    review(events, 25).filter((c) => c.status === "uncertain").length,
    2,
  );
  assert.equal(
    review(events, 25, [{ callId: "distress", at: 23, ackId: "truck" }]).filter(
      (c) => c.reply,
    ).length,
    1,
  );
});
test("deterministic for out-of-order streams", () => {
  const events = drill("truck");
  assert.deepEqual(review(events, 25), review(events.toReversed(), 25));
});
test("wrong, partial and overlapping identifiers do not pair", () => {
  for (const fields of [
    { from: "Dispatch" },
    { to: "Truck 40" },
    { start: 12 },
  ]) {
    const events = drill("truck").map((e) =>
      e.id === "truck" ? { ...e, ...fields } : e,
    );
    assert.equal(
      review(events, 25).find((c) => c.event.id === "distress").status,
      "open",
    );
  }
});
test("a second reply to an earlier unconfirmed call must not falsely resolve a newer call", () => {
  const events = drill("truck");
  const first = events.find((e) => e.id === "distress");
  const reply = events.find((e) => e.id === "truck");
  events.push(
    { ...first, id: "second", start: 19, end: 20 },
    { ...reply, id: "repeat", start: 21, end: 22 },
  );
  assert.equal(
    review(events, 25).find((c) => c.event.id === "second").status,
    "uncertain",
  );
});
