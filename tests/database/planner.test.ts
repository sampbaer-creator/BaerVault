import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("planner restricts private entries and keeps groceries in the current household", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated;create schema auth;
 grant usage on schema auth to authenticated;
 create function auth.jwt() returns jsonb language sql as $$select current_setting('test.jwt',true)::jsonb$$;`);
    await db.exec(
      await readFile(
        new URL(
          "../../supabase/migrations/20261227021622_planner_items.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec("set role authenticated");
    const session = (sub: string, org: string) =>
      db.query("select set_config('test.jwt',$1,false)", [
        JSON.stringify({ sub, o: { id: org } }),
      ]);
    const add = (kind: string) =>
      db.query(
        "insert into planner_items(id,owner_id,org_id,title,kind,day,cadence) values(gen_random_uuid(),'one','a','test',$1,current_date,'Once')",
        [kind],
      );
    const visible = async () =>
      (await db.query("select kind from planner_items order by kind")).rows;
    await session("one", "a");
    await add("Grocery");
    await add("Note");
    await add("Habit");
    assert.equal((await visible()).length, 3);
    await session("two", "a");
    assert.deepEqual(await visible(), [{ kind: "Grocery" }]);
    await assert.rejects(add("Meal"));
    await assert.rejects(db.exec("update planner_items set kind='Note'"));
    assert.equal(
      (
        await db.query(
          "update planner_items set version=2 where version=1 returning id",
        )
      ).rows.length,
      1,
    );
    assert.equal(
      (await db.query("delete from planner_items where version=1 returning id"))
        .rows.length,
      0,
    );
    await session("one", "b");
    assert.deepEqual(await visible(), []);
    await assert.rejects(add("Note"));
    await session("", "a");
    assert.deepEqual(await visible(), []);
    await session("one", "");
    assert.deepEqual(await visible(), []);
    await assert.rejects(add("Grocery"));
    await db.exec("set role anon");
    await assert.rejects(visible());
  } finally {
    await db.close();
  }
});
