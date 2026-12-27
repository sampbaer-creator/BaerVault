import assert from "node:assert/strict";
import { test } from "node:test";
import { assistantV2 } from "../../features/assistant/v2";
import { blank, occurs } from "../../features/planner/model";
import { scheduleDates } from "../../features/planner/schedule-model";
import { calendarCash, cashPeriod } from "../../features/planner/cash";
test("assistant splits explicit purchases and mixed planning requests", () => {
  const result = assistantV2("Add $12 coffee and $45 gas", "2026-12-27", null);
  assert.deepEqual(
    result.rows.map((r) => r.amount),
    [12, 45],
  );
  const mixed = assistantV2(
    "Gym at 7, buy oat milk, call mom on Sunday",
    "2026-12-28",
    null,
  );
  assert.deepEqual(
    mixed.rows.map((r) => r.kind),
    ["Event", "Grocery", "Task"],
  );
  assert.equal(mixed.rows[0].clock, "");
  assert.equal(mixed.rows[2].day, "2027-01-03");
});
test("assistant changes verified existing entries only, with version and explicit date", () => {
  const event = {
    ...blank("Event", "2026-12-27"),
    title: "Dentist appointment",
    version: 3,
  };
  assert.equal(
    assistantV2("Move dentist to purple", "2026-12-27", null, [], [event]).rows
      .length,
    0,
  );
  const moved = assistantV2(
    "Move dentist to Friday",
    "2026-12-27",
    null,
    [],
    [event],
  ).rows[0];
  assert.equal(moved.targetId, event.id);
  assert.equal(moved.targetVersion, 3);
  assert.equal(moved.day, "2027-01-01");
});
test("repeat exceptions and archive honor calendar dates", () => {
  const event = {
    ...blank("Task", "2026-12-27"),
    cadence: "Daily" as const,
    metadata: { repeatUntil: "2026-12-30", skips: ["2026-12-28"] },
  };
  assert.equal(occurs(event, "2026-12-27"), true);
  assert.equal(occurs(event, "2026-12-28"), false);
  assert.equal(occurs(event, "2026-12-31"), false);
  assert.equal(
    occurs({ ...event, metadata: { archived: true } }, "2026-12-27"),
    false,
  );
});
test("monthly schedule clamps shorter months and expected income stays separate", () => {
  assert.deepEqual(scheduleDates("2027-01-31", true).slice(0, 3), [
    "2027-01-31",
    "2027-02-28",
    "2027-03-31",
  ]);
  const rows = calendarCash(
    { month: "Dec", incomeEntries: [], categories: [] },
    [],
    "2026-12-27",
    [
      {
        id: "a",
        title: "Rent",
        due_date: "2026-12-28",
        direction: "expense",
        amount: 100,
        category: "Housing",
        status: "pending",
      },
      {
        id: "b",
        title: "Payroll",
        due_date: "2026-12-30",
        direction: "income",
        amount: 200,
        category: "",
        status: "pending",
      },
      {
        id: "c",
        title: "Paid",
        due_date: "2026-12-29",
        direction: "expense",
        amount: 100,
        category: "Housing",
        status: "settled",
      },
    ],
  );
  const values = cashPeriod(rows, "2026-12-01", "2026-12-31", "2026-12-27");
  assert.equal(values.receivedActual, 0);
  assert.equal(values.expectedIncome, 200);
  assert.equal(values.left, 100);
  assert.equal(values.billsBeforePayday, 100);
});
