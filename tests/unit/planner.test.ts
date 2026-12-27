import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dateOf,
  parseLine,
  shift,
  occurs,
  toggle,
  entrySchema,
  sampleItems,
  demoDay,
} from "../../features/planner/model";

test("recurrences use local calendar dates, including weekends and year boundaries", () => {
  const entry = sampleItems()[0];
  assert.equal(shift("2026-12-31", 1), "2027-01-01");
  assert.equal(dateOf(shift("2028-03-01", -1)).getDate(), 29);
  assert.equal(
    occurs({ ...entry, cadence: "Weekly" }, shift(demoDay, 7)),
    true,
  );
  assert.equal(
    occurs({ ...entry, cadence: "Daily" }, shift(demoDay, -1)),
    false,
  );
  assert.equal(occurs({ ...entry, cadence: "Weekdays" }, "2026-08-22"), false);
  assert.equal(occurs({ ...entry, cadence: "Weekdays" }, "2026-08-24"), true);
});
test("completion can be undone without touching other dates", () => {
  const entry = sampleItems().find((i) => i.kind === "Habit")!;
  const next = shift(demoDay, 1);
  const updated = toggle(entry, next);
  assert.deepEqual(updated.checks, [demoDay, next]);
  assert.deepEqual(toggle(updated, next), entry);
});
test("reject invalid dates, times, blank titles and unsupported record types", () => {
  for (const row of sampleItems())
    assert.deepEqual(entrySchema.parse(row), row);
  for (const bad of [
    { day: "2026-02-30" },
    { title: "   " },
    { kind: "Bank" },
    { clock: "24:30" },
  ])
    assert.equal(
      entrySchema.safeParse({ ...sampleItems()[0], ...bad }).success,
      false,
    );
});
test("quick capture previews local dates and explicitly shared groceries", () => {
  assert.deepEqual(parseLine("Track practice tomorrow at 6 pm", demoDay), {
    day: "2026-08-21",
    title: "Track practice",
    kind: "Event",
    clock: "18:00",
  });
  assert.equal(parseLine("Buy oat milk", demoDay).kind, "Grocery");
  assert.equal(
    parseLine("Note: Friday at 9 am", demoDay).title,
    "Friday at 9 am",
  );
  assert.equal(parseLine("Lunch Friday at 12 pm", demoDay).clock, "12:00");
});
