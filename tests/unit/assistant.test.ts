import assert from "node:assert/strict";
import { test } from "node:test";
import {
  localReply,
  confirmationSchema,
  newDraft,
  summarize,
} from "../../features/assistant/model";
import { augustBudget } from "../../lib/demo/mockFinanceData";
const today = "2026-08-20",
  summary = summarize(augustBudget);
test("assistant offers editable finance and planner drafts with dates and category suggestions", () => {
  const reply = localReply(
    "Spent $42.32 at Costco today, buy milk",
    today,
    summary,
  );
  assert.deepEqual(
    reply.rows.map((r) => r.kind),
    ["Expense", "Grocery"],
  );
  assert.equal(reply.rows[0].category, "Groceries");
  assert.equal(reply.rows[0].amount, 42.32);
  assert.equal(reply.rows[1].title, "milk");
  assert.equal(
    confirmationSchema.safeParse({
      batch: crypto.randomUUID(),
      rows: reply.rows,
    }).success,
    true,
  );
  assert.equal(
    localReply("received $1,500 from payroll yesterday", today, summary).rows[0]
      .amount,
    1500,
  );
  assert.equal(
    localReply("budget $600 for groceries next month", today, summary).rows[0]
      .day,
    "2026-09-01",
  );
  assert.equal(
    localReply("How much is left in groceries?", today, summary).rows.length,
    0,
  );
});
test("invalid financial drafts cannot be confirmed", () => {
  const batch = crypto.randomUUID(),
    pick = {
      ...newDraft("Expense", today),
      title: "Groceries",
      category: "Groceries",
      amount: 42,
    };
  for (const change of [
    { amount: 0 },
    { amount: -42 },
    { amount: 4.333 },
    { day: "2026-02-30" },
    { category: "" },
    { kind: "Delete" },
  ])
    assert.equal(
      confirmationSchema.safeParse({ batch, rows: [{ ...pick, ...change }] })
        .success,
      false,
    );
  assert.equal(
    confirmationSchema.safeParse({ batch, rows: Array(13).fill(pick) }).success,
    false,
  );
});

test("keyless capture supports purchase, new category, budget, and contextual follow-ups", () => {
  for (const text of [
    "add $45 at Costco",
    "log 45 for groceries",
    "Spent $45 at Costco",
    "add purchase $45 at Costco",
  ]) {
    const row = localReply(text, today, summary).rows[0];
    assert.equal(row.kind, "Expense", text);
    assert.equal(row.amount, 45, text);
    assert.equal(row.category, "Groceries", text);
  }
  const category = localReply("add a dining out category", today, summary)
    .rows[0];
  assert.equal(category.kind, "Category");
  assert.equal(category.category, "dining out");
  const budget = localReply("set groceries to $500 a month", today, summary)
    .rows[0];
  assert.equal(budget.kind, "Budget");
  assert.equal(budget.category, "Groceries");
  assert.equal(budget.amount, 500);
  const first = localReply("add an expense at Costco", today, summary);
  assert.equal(first.rows.length, 0);
  const follow = localReply("42.32", today, summary, [
    { role: "user", text: "add an expense at Costco" },
    { role: "assistant", text: first.message },
  ]);
  assert.equal(follow.rows[0].amount, 42.32);
  assert.equal(follow.rows[0].kind, "Expense");
  assert.equal(
    localReply("remind me to pay rent $1000 on Friday", today, summary).rows[0]
      .kind,
    "Task",
  );
  assert.deepEqual(
    localReply("add milk and eggs to my grocery list", today, summary).rows.map(
      (r) => r.title,
    ),
    ["milk", "eggs"],
  );
  assert.equal(
    localReply("create habit drink water every weekday", today, summary).rows[0]
      .cadence,
    "Weekdays",
  );
  assert.match(
    localReply("How much grocery money is left?", today, summary).message,
    /remaining/,
  );
  assert.equal(localReply("delete groceries", today, summary).rows.length, 0);
});

test("currency markers take precedence over quantities and times; ambiguous values require clarification", () => {
  assert.equal(
    localReply("record 2 coffees for $10", today, summary).rows[0].amount,
    10,
  );
  assert.equal(
    localReply("spent at 7 pm $42 at Costco", today, summary).rows[0].amount,
    42,
  );
  assert.equal(
    localReply("spent $42.123 at Costco", today, summary).rows.length,
    0,
  );
  assert.equal(
    localReply("record 2 coffees for 10", today, summary).rows.length,
    0,
  );
  assert.equal(
    localReply("spent $10 and $20 on groceries", today, summary).rows.length,
    0,
  );
  assert.equal(
    localReply("spent -$10 at Costco", today, summary).rows.length,
    0,
  );
  assert.equal(
    localReply("spent $1,23 at Costco", today, summary).rows.length,
    0,
  );
  assert.equal(
    localReply("create category 401k", today, summary).rows[0].kind,
    "Category",
  );
});
