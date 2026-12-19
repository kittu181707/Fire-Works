import test from "node:test";
import assert from "node:assert/strict";
import { extract } from "../src/extract.ts";
import { review } from "../src/review.ts";
const parse = (text, i = 0, target = null) =>
  extract({ text, start: i * 3, end: i * 3 + 2 }, i ? "A" : "B", i, target);
const check = (a, b, target) =>
  review([parse(a, 0, target), parse(b, 1)], 10)[0];
test("unfamiliar units and reversed order in a reply", () => {
  const call = check(
    "May day, ladder nine to command, trapped",
    "Ladder nine command copies your mayday",
  );
  assert.equal(call.status, "suggested");
  assert.equal(call.event.from, "Ladder 9");
  assert.equal(call.reply.kind, "ack");
});
test("recipient assumption is explicit and can be disabled", () => {
  const call = "Mayday, rescue six";
  const ack = "Command copies rescue 6";
  assert.equal(check(call, ack).status, "open");
  assert.equal(check(call, ack, "Dispatch").status, "open");
  assert.equal(check(call, ack, "Command").event.assumed, true);
  assert.equal(check(call, ack, "Command").status, "suggested");
});
test("copy alone cannot link to a unit", () => {
  assert.equal(
    check("engine seven to command requesting water", "copy").status,
    "uncertain",
  );
});
test("unclear unit, response polarity, multiple units and partial numbers never pair", () => {
  for (const reply of [
    "command copies engine nine",
    "command copies engine seven zero",
    "command copies engine seven alpha",
    "command copies engine seven and truck two",
    "command did not copy engine seven",
    "engine seven copies command",
    "copy engine seven",
  ]) {
    assert.ok(
      !check("engine seven to command requesting support", reply).reply,
      reply,
    );
  }
});
test("does not invent a call for an update, negation or silence", () => {
  for (const text of [
    "",
    "no mayday",
    "rescue one standing by",
    "do not send water",
  ])
    assert.deepEqual(review([parse(text)], 20), []);
});
test("distress details do not negate a Mayday", () => {
  for (const text of [
    "mayday, no air",
    "may day truck three unable to move",
    "mayday command do you copy",
  ])
    assert.equal(parse(text).kind, "mayday");
  for (const text of ["cancel the mayday", "false mayday", "mayday cleared"])
    assert.equal(parse(text).kind, "unclear");
});
test("command sending a request and a unit asking for confirmation do not count as replies", () => {
  assert.equal(parse("command to engine six need support").from, "Command");
  assert.equal(
    check("engine six to command need water", "engine six to command copy")
      .status,
    "uncertain",
  );
});

test("medical support is not a second unit and joined numeric IDs still work", () => {
  assert.equal(
    parse("Rescue three to Command send medical support").from,
    "Rescue 3",
  );
  assert.equal(parse("Engine12 to Command need assistance").from, "Engine 12");
  assert.equal(
    parse("Truck aid to Command requesting ventilation").from,
    "Unknown",
  );
});
