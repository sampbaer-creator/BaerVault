import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

// The rules are described at the top of app/styles/system.css.
const files = ["app", "components", "features"].flatMap((dir) =>
  readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".css"))
    .map((name) => `${dir}/${name}`),
);

function offenders(check: (prop: string, value: string) => boolean) {
  const found: string[] = [];
  for (const file of files) {
    const css = readFileSync(file, "utf8").replace(/\/\*[^]*?\*\//g, (comment) =>
      comment.replace(/[^\n]/g, " "),
    );
    for (const match of css.matchAll(/(?<=[{;\s])([a-z-]+)\s*:\s*([^;{}]+)/g)) {
      const [, prop, raw] = match;
      const value = raw.replace("!important", "").trim();
      if (check(prop, value))
        found.push(
          `${file}:${css.slice(0, match.index).split("\n").length} ${prop}: ${value}`,
        );
    }
  }
  return found;
}

test("text uses the type scale", () => {
  assert.ok(files.length > 20);
  assert.deepEqual(
    offenders(
      (prop, value) =>
        prop === "font-size" &&
        !/^(0|inherit|(var\(--(type|text|workspace-title)[\w-]*\))|max\(1rem, 16px\))$/.test(
          value,
        ),
    ),
    [],
  );
});

test("spacing sits on the 8-point grid", () => {
  const onGrid = (px: number) =>
    px <= 2 || px === 4 || px === 12 || px % 8 === 0;
  assert.deepEqual(
    offenders(
      (prop, value) =>
        /^(padding|margin|gap|row-gap|column-gap)(-|$)/.test(prop) &&
        [...value.matchAll(/(?<![\w.#])-?(\d*\.?\d+)(px|rem)\b/g)].some(
          ([, n, unit]) => !onGrid(Number(n) * (unit === "rem" ? 16 : 1)),
        ),
    ),
    [],
  );
});
