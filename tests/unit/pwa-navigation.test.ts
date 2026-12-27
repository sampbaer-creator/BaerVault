import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { isLocalPlannerNavigation } from "../../lib/helpers/plannerNavigation";
import { readBudgetSnapshot } from "../../lib/helpers/budgetSnapshot";

test("only mounted planner tabs bypass server navigation", () => {
  for (const path of ["/demo", "/dashboard"]) {
    assert.equal(isLocalPlannerNavigation(path, path), true);
    for (const view of [
      "Today",
      "Habits",
      "Calendar",
      "Vision board",
      "Search",
      "Groceries",
      "Tasks",
      "Focus",
    ]) {
      assert.equal(
        isLocalPlannerNavigation(
          path,
          path + "?view=" + encodeURIComponent(view),
        ),
        true,
      );
    }
    for (const href of [
      "/budget",
      "/demo/budget",
      path + "?month=8",
      path + "?view=Habits&year=2026",
      path + "?view=unknown",
      path + "?view=Today#content",
      "//other.example/demo",
      "https://other.example/demo",
    ]) {
      assert.equal(isLocalPlannerNavigation(path, href), false, href);
    }
  }
  assert.equal(
    isLocalPlannerNavigation("/budget", "/budget?view=Today"),
    false,
  );
});

test("existing budget reads start concurrently without initialization", async () => {
  let release!: (value: { id: string }) => void;
  const first = new Promise<{ id: string }>((resolve) => {
    release = resolve;
  });
  const calls: string[] = [];
  const snapshot = readBudgetSnapshot(
    () => {
      calls.push("month");
      return first;
    },
    async () => {
      calls.push("income");
      return [100];
    },
    async () => {
      assert.fail("existing month must not be initialized");
    },
  );
  assert.deepEqual(calls, ["month", "income"]);
  release({ id: "existing" });
  assert.deepEqual(await snapshot, {
    month: { id: "existing" },
    income: [100],
    isNewlyCreated: false,
  });
});

test("missing month initializes once then reloads the carried-forward data", async () => {
  let reads = 0,
    writes = 0;
  const snapshot = await readBudgetSnapshot(
    async () => (++reads === 1 ? null : { id: "new" }),
    async () => [],
    async () => {
      writes++;
      return true;
    },
  );
  assert.equal(reads, 2);
  assert.equal(writes, 1);
  assert.deepEqual(snapshot, {
    month: { id: "new" },
    income: [],
    isNewlyCreated: true,
  });
});

test("failed month reads never trigger initialization", async () => {
  await assert.rejects(
    readBudgetSnapshot(
      async () => {
        throw new Error("failed query");
      },
      async () => [],
      async () => {
        assert.fail("failed read is not an absent month");
      },
    ),
    /failed query/,
  );
});

const worker = readFileSync("public/sw.js", "utf8");
const origin = "https://www.baervault.company";
const helpers = runInNewContext(worker + "\n({ assetCache, canStore })", {
  URL,
  self: { location: { origin }, addEventListener() {} },
}) as {
  assetCache(request: Request): string | null;
  canStore(response: Response): boolean;
};

test("service worker allowlist excludes authenticated and dynamic data", () => {
  const classify = (path: string, init?: RequestInit) =>
    helpers.assetCache(new Request(new URL(path, origin), init));
  assert.equal(
    classify("/_next/static/chunks/test.js"),
    "bearvault-immutable-v1",
  );
  assert.equal(
    classify("/appearance/material-light.webp"),
    "bearvault-static-v4",
  );
  for (const path of [
    "/dashboard",
    "/demo",
    "/budget",
    "/transactions",
    "/api/assistant",
    "/api/auth",
    "/_next/static/chunks/test.js?_rsc=1",
    "https://external.example/icon.png",
  ]) {
    assert.equal(classify(path), null, path);
  }
  assert.equal(
    classify("/_next/static/chunks/test.js", { headers: { RSC: "1" } }),
    null,
  );
  assert.equal(
    classify("/icon.png", { headers: { Authorization: "Bearer test" } }),
    null,
  );
  assert.equal(classify("/manifest.webmanifest", { method: "POST" }), null);
});

test("service worker refuses private, RSC, errored, and redirected responses", () => {
  assert.equal(
    helpers.canStore(
      new Response("public", {
        headers: { "cache-control": "public, max-age=31536000" },
      }),
    ),
    true,
  );
  for (const cacheControl of ["private", "no-store", "public, no-store"]) {
    assert.equal(
      helpers.canStore(
        new Response("private", { headers: { "cache-control": cacheControl } }),
      ),
      false,
    );
  }
  assert.equal(
    helpers.canStore(
      new Response("RSC", { headers: { "content-type": "text/x-component" } }),
    ),
    false,
  );
  assert.equal(helpers.canStore(new Response("error", { status: 500 })), false);
  assert.equal(helpers.canStore(Response.redirect(origin)), false);
});
