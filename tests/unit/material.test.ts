import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createMaterialMaps,
  MATERIAL_SIZE,
} from "../../features/appearance/material";

test("procedural normal, roughness and occlusion maps are deterministic and bounded", () => {
  const maps = createMaterialMaps();
  assert.equal(maps.length, MATERIAL_SIZE * MATERIAL_SIZE * 4);
  assert.deepEqual(maps, createMaterialMaps());
  const range = (component: number) => {
    let min = 255,
      max = 0;
    for (let i = component; i < maps.length; i += 4) {
      min = Math.min(min, maps[i]);
      max = Math.max(max, maps[i]);
    }
    return [min, max];
  };
  const [nxMin, nxMax] = range(0);
  const [nyMin, nyMax] = range(1);
  const [rMin, rMax] = range(2);
  const [aoMin, aoMax] = range(3);
  assert.ok(nxMin < 128 && nxMax > 128 && nyMin < 128 && nyMax > 128);
  assert.ok(rMin >= 70 && rMax <= 190 && rMax > rMin);
  assert.ok(aoMin >= 150 && aoMax <= 255 && aoMax > aoMin);
});
