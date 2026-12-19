import test from "node:test";
import assert from "node:assert/strict";
import { summarize } from "../src/debrief.ts";
import { review } from "../src/review.ts";

const request = {
  id: "r",
  kind: "request",
  start: 0,
  end: 1,
  from: "A",
  to: "B",
};
const mayday = {
  ...request,
  id: "m",
  kind: "mayday",
  start: 2,
  end: 4,
  from: "C",
};
const ack = { id: "a", kind: "ack", start: 5.5, end: 7, from: "B", to: "C" };
const events = [request, mayday, ack];
test("debrief prioritizes Mayday without counting suggested matches", () => {
  const calls = review(events, 7);
  const summary = summarize(Object.freeze(calls));
  assert.equal(summary.priority.event.id, "m");
  assert.equal(summary.pending, 2);
  assert.equal(summary.longestDelay, null);
  assert.equal(calls[0].event.id, "r");
});
test("confirmation updates priority and gap only after its timestamp", () => {
  const decisions = [{ callId: "m", ackId: "a", at: 8 }];
  assert.equal(summarize(review(events, 7, decisions)).confirmed, 0);
  const result = summarize(review(events, 8, decisions));
  assert.equal(result.priority.event.id, "r");
  assert.equal(result.longestDelay, 1.5);
  assert.equal(result.confirmed, 1);
  assert.equal(result.pending, 1);
});
test("empty interval has no priority or invented timing", () => {
  assert.deepEqual(summarize(review(events, 0)), {
    confirmed: 0,
    pending: 0,
    priority: null,
    longestDelay: null,
  });
});
test("a rejected match still needs a confirmed reply", () => {
  const result = summarize(
    review(events, 8, [{ callId: "m", ackId: null, at: 8 }]),
  );
  assert.equal(result.priority.status, "rejected");
  assert.equal(result.longestDelay, null);
});
