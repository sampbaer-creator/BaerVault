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

import { maskCommand, geminiReply } from "../../features/assistant/gemini";

test("free Gemini requests contain only masked instructions; real amounts and names are restored locally", async () => {
  const text =
    "Spent $42.32 at Secret Merchant on 2026-08-20 and buy special milk";
  const masked = maskCommand(text);
  assert.doesNotMatch(
    masked.masked,
    /42\.32|Secret|Merchant|2026|special|milk/,
  );
  const find = (kind: string, value: string) =>
    "[" +
    Object.entries(masked.refs).find(
      ([, r]) => r.kind === kind && r.value === value,
    )![0] +
    "]";
  const merchant = find("text", "Secret Merchant"),
    amount = find("amount", "$42.32"),
    day = find("date", "2026-08-20"),
    grocery = find("text", "special milk");
  const fakeFetch: typeof fetch = async (input, init) => {
    assert.match(String(input), /gemini-3.1-flash-lite:generateContent$/);
    const body = String(init?.body);
    assert.doesNotMatch(
      body,
      /42\.32|Secret Merchant|2026-08-20|special milk|940\.44/,
    );
    const rows = [
      {
        kind: "Expense",
        title: merchant,
        category: "Groceries",
        amountRef: amount,
        date: day,
        timeRef: "",
        cadence: "Once",
        detail: "",
      },
      {
        kind: "Grocery",
        title: grocery,
        category: "",
        amountRef: "",
        date: "today",
        timeRef: "",
        cadence: "Once",
        detail: "",
      },
    ];
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [{ text: JSON.stringify({ rows, clarification: "" }) }],
            },
          },
        ],
      }),
      { status: 200 },
    );
  };
  const reply = await geminiReply("mock-key", text, today, summary, fakeFetch);
  assert.equal(reply.rows[0].title, "Secret Merchant");
  assert.equal(reply.rows[0].amount, 42.32);
  assert.equal(reply.rows[0].day, today);
  assert.equal(reply.rows[1].title, "special milk");
});
