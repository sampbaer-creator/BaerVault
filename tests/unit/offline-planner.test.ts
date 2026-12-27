import assert from "node:assert/strict";
import { test } from "node:test";
import { blank } from "../../features/planner/model";
import {
  applyPending,
  matchesCommitted,
  nextEntry,
} from "../../features/planner/offline-model";
test("offline queue overlays sequential create, edit and archive without duplicate IDs", () => {
  const item = { ...blank("Task", "2026-12-27"), title: "Walk" };
  const first = { entry: item, remove: false };
  const second = {
    entry: { ...nextEntry(first), title: "Walk dog" },
    remove: false,
  };
  const third = { entry: nextEntry(second), remove: true };
  const rows = applyPending([], [first, second, third]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, "Walk dog");
  assert.equal(rows[0].version, 3);
  assert.equal(rows[0].metadata?.archived, true);
  assert.deepEqual(applyPending(rows, [first]), rows);
});
test("lost responses match exact version and content only", () => {
  const op = {
    entry: { ...blank("Task", "2026-12-27"), title: "Walk" },
    remove: false,
  };
  const settled = nextEntry(op);
  assert.equal(matchesCommitted(op, { ...settled, metadata: {} }), true);
  assert.equal(
    matchesCommitted(op, { ...settled, title: "Changed elsewhere" }),
    false,
  );
  assert.equal(matchesCommitted(op, { ...settled, version: 2 }), false);
});
