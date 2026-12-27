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

test("quantified habit tracks actual daily value and completion without changing other days", async () => {
  const { recordReading, toggle } =
    await import("../../features/planner/model");
  const habit = {
    ...blank("Habit", "2026-12-27"),
    title: "Read",
    metadata: { measure: { goal: 20, unit: "pages" } },
  };
  const partial = recordReading(habit, "2026-12-27", 12);
  assert.equal(partial.metadata?.readings?.["2026-12-27"], 12);
  assert.equal(partial.checks.length, 0);
  const full = recordReading(partial, "2026-12-28", 24);
  assert.deepEqual(full.checks, ["2026-12-28"]);
  const reopened = toggle(full, "2026-12-28");
  assert.equal(reopened.metadata?.readings?.["2026-12-28"], 0);
  assert.equal(reopened.metadata?.readings?.["2026-12-27"], 12);
});
