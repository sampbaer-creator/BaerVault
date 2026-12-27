import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { newDraft, type Draft } from "../../features/assistant/model";

test("assistant confirmation is atomic, idempotent, uses the ledger and respects household and owner", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role;create schema auth;grant usage on schema auth to authenticated;create function auth.jwt() returns jsonb language sql as $$select current_setting('request.jwt.claims',true)::jsonb$$;create function auth.role() returns text language sql as $$select 'authenticated'::text$$;",
    );
    const folder = new URL("../../supabase/migrations/", import.meta.url);
    for (const file of (await readdir(folder))
      .filter((f) => f.endsWith(".sql"))
      .sort())
      await db.exec(
        (await readFile(new URL(file, folder), "utf8")).replace(
          "create extension if not exists pgcrypto;",
          "",
        ),
      );
    await db.exec(
      "insert into households(clerk_org_id,name) values('org_a','A'),('org_b','B')",
    );
    const jwt = (sub: string, org: string) =>
      db.query("select set_config('request.jwt.claims',$1,false)", [
        JSON.stringify({ sub, o: { id: org } }),
      ]);
    const commit = (rows: Draft[], batch = crypto.randomUUID()) =>
      db.query("select commit_assistant_batch($1,$2::jsonb)", [
        batch,
        JSON.stringify(rows),
      ]);
    const summary = async () =>
      (
        await db.query<{
          s: {
            planned: number;
            spent: number;
            income: number;
            remaining: number;
            categories: {
              name: string;
              planned: number;
              spent: number;
              remaining: number;
            }[];
          } | null;
        }>("select assistant_budget_summary(2026,12) as s")
      ).rows[0].s;
    const count = async (table: string) =>
      (await db.query<{ n: number }>("select count(*)::int as n from " + table))
        .rows[0].n;
    await db.exec("set role authenticated");
    await jwt("a", "org_a");
    assert.equal((await summary())?.spent, 0);
    assert.equal(
      await count("budget_months"),
      0,
      "reading totals does not create a budget month",
    );
    const day = "2026-12-26",
      batch = crypto.randomUUID();
    const purchase = {
      ...newDraft("Expense", day),
      title: "Costco",
      category: "Groceries",
      amount: 42.32,
    };
    const plan = {
      ...newDraft("Budget", day),
      title: "Groceries",
      category: "Groceries",
      amount: 600,
    };
    const income = {
      ...newDraft("Income", day),
      title: "Payroll",
      amount: 1800,
    };
    const note = {
      ...newDraft("Note", day),
      title: "Private",
      detail: "Private note",
    };
    const grocery = { ...newDraft("Grocery", day), title: "Milk" };
    const rows = [purchase, plan, income, note, grocery];
    await commit(rows, batch);
    await commit(rows, batch);
    assert.equal(await count("budget_entries"), 1);
    assert.equal(await count("income_entries"), 1);
    assert.equal(await count("planner_items"), 2);
    assert.equal((await summary())?.planned, 600);
    assert.equal((await summary())?.spent, 42.32);
    assert.equal((await summary())?.income, 1800);
    assert.equal((await summary())?.remaining, 557.68);
    await assert.rejects(commit([{ ...purchase, amount: 12 }], batch));
    await assert.rejects(
      commit([
        { ...purchase, amount: 12 },
        { ...note, clock: "invalid" },
      ]),
    );
    assert.equal(
      await count("budget_entries"),
      1,
      "failed batch rolls back first expense",
    );
    assert.equal(
      await count("assistant_receipts"),
      1,
      "failed batch rolls back receipt",
    );
    await commit([
      {
        ...newDraft("Category", day),
        title: "Groceries",
        category: "groceries",
      },
      { ...newDraft("Category", day), title: "Travel", category: "Travel" },
    ]);
    assert.equal(
      (await summary())?.planned,
      600,
      "creating an existing category never resets its budget",
    );
    assert.equal(
      (await summary())?.categories.find((c) => c.name === "Travel")?.planned,
      0,
    );
    const target = (
      await db.query<{ id: string; version: number }>(
        "select id,version from planner_items where kind='Note'",
      )
    ).rows[0];
    const archive = {
      ...note,
      operation: "archive" as const,
      targetId: target.id,
      targetVersion: target.version,
    };
    await commit([archive]);
    assert.equal(
      (
        await db.query<{ archived: boolean }>(
          "select (metadata->>'archived')::boolean as archived from planner_items where id=$1",
          [target.id],
        )
      ).rows[0].archived,
      true,
    );
    await assert.rejects(commit([archive]));
    await jwt("b", "org_a");
    await assert.rejects(
      commit([
        { ...archive, operation: "restore", targetVersion: target.version + 1 },
      ]),
    );
    await jwt("a", "org_a");
    await commit([
      { ...archive, operation: "restore", targetVersion: target.version + 1 },
    ]);
    const scheduleId = crypto.randomUUID();
    await db.query(
      "insert into finance_commitments(id,household_id,direction,title,amount,due_date,category) select $1,id,'expense','Electric',80,'2026-12-28','Utilities' from households where clerk_org_id='org_a'",
      [scheduleId],
    );
    await jwt("a", "org_b");
    await assert.rejects(
      db.query("select settle_finance_commitment($1,'2026-12-28',false)", [
        scheduleId,
      ]),
    );
    await jwt("a", "org_a");
    await db.query("select settle_finance_commitment($1,'2026-12-28',false)", [
      scheduleId,
    ]);
    await db.query("select settle_finance_commitment($1,'2026-12-28',false)", [
      scheduleId,
    ]);
    assert.equal(await count("budget_entries"), 2);
    assert.equal((await summary())?.spent, 122.32);
    const existingId = (
      await db.query<{ id: string }>(
        "select id from budget_entries where description='Costco'",
      )
    ).rows[0].id;
    const linkId = crypto.randomUUID();
    await db.query(
      "insert into finance_commitments(id,household_id,direction,title,amount,due_date,category) select $1,id,'expense','Costco',42.32,'2026-12-26','Groceries' from households where clerk_org_id='org_a'",
      [linkId],
    );
    await jwt("a", "org_b");
    await assert.rejects(
      db.query("select link_finance_commitment($1,$2)", [linkId, existingId]),
    );
    await jwt("a", "org_a");
    await db.query("select link_finance_commitment($1,$2)", [
      linkId,
      existingId,
    ]);
    await db.query("select link_finance_commitment($1,$2)", [
      linkId,
      existingId,
    ]);
    assert.equal(
      await count("budget_entries"),
      2,
      "linking cannot post a duplicate",
    );
    const duplicate = crypto.randomUUID();
    await db.query(
      "insert into finance_commitments(id,household_id,direction,title,amount,due_date,category) select $1,id,'expense','Duplicate Costco',42.32,'2026-12-26','Groceries' from households where clerk_org_id='org_a'",
      [duplicate],
    );
    await assert.rejects(
      db.query("select link_finance_commitment($1,$2)", [
        duplicate,
        existingId,
      ]),
    );
    await db.query("delete from budget_entries where description='Electric'");
    await jwt("b", "org_a");
    assert.equal(await count("planner_items"), 1);
    assert.equal(await count("assistant_receipts"), 0);
    assert.equal((await summary())?.spent, 42.32);
    await jwt("a", "org_b");
    assert.equal((await summary())?.spent, 0);
    assert.equal(await count("budget_entries"), 0);
    assert.equal(await count("planner_items"), 0);
    await jwt("a", "missing");
    assert.equal(await summary(), null);
    await assert.rejects(commit([purchase]));
    await jwt("", "org_a");
    assert.equal(await summary(), null);
    await assert.rejects(commit([purchase]));
    await jwt("a", "org_a");
    assert.equal(
      (
        await db.query<{ allowed: boolean }>(
          "select consume_assistant_quota() as allowed",
        )
      ).rows[0].allowed,
      true,
    );
    assert.equal(
      (
        await db.query<{ allowed: boolean }>(
          "select consume_assistant_quota() as allowed",
        )
      ).rows[0].allowed,
      false,
    );
    await assert.rejects(db.exec("update assistant_quota set request_count=0"));
    await db.exec("set role anon");
    await assert.rejects(summary());
    await assert.rejects(commit([purchase]));
  } finally {
    await db.close();
  }
});
