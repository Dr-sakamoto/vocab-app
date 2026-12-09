import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { WORLD, WORLD_COLORS } from "../lib/worldPalette.js";
import { RESOURCE_ORES as RESOURCES } from "../lib/mining.js";

// 絵の世界（坑道・空・集落・鉱石）の色を、Pinterest ボードから作った共通パレット
// （lib/worldPalette.ts）にそろえておくためのテスト。思いつきの色が混ざって
// 世界観がばらけるのを防ぐ。UI の色（石板・文字・ボタン）は対象外。

const palette = new Set(WORLD_COLORS.map((c) => c.toLowerCase()));

test("パレットの色は16進6桁で、重複しない", () => {
  for (const [name, hex] of Object.entries(WORLD)) {
    assert.match(hex, /^#[0-9a-f]{6}$/, name);
  }
  assert.equal(palette.size, WORLD_COLORS.length);
});

test("資源鉱石の色はパレットから選ぶ", () => {
  for (const ore of RESOURCES) {
    assert.ok(palette.has(ore.color.toLowerCase()), `${ore.name}: ${ore.color}`);
  }
});

test("空・雲・草・土・小石の色は、どの時間帯・テーマでもパレットから選ぶ", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const found = [...css.matchAll(/--mine-(sky|cloud|grass|dirt|pebble):\s*(#[0-9a-fA-F]{6})/g)];
  assert.ok(found.length >= 15, `見つかった数: ${found.length}`);
  for (const [, name, hex] of found) {
    assert.ok(palette.has(hex.toLowerCase()), `--mine-${name}: ${hex}`);
  }
});

test("集落の絵は色を直書きせず、パレットから選ぶ", () => {
  const src = readFileSync(new URL("../app/components/village/VillageArt.tsx", import.meta.url), "utf8");
  const literals = src.match(/["'`]#[0-9a-fA-F]{3,6}["'`]/g) ?? [];
  assert.deepEqual(literals, []);
});

test("炭鉱夫・カナリア・予告の鉱石・地層の色はパレットから選ぶ", () => {
  const src = readFileSync(new URL("../app/components/game/Mine.tsx", import.meta.url), "utf8");
  const bodyOf = (name) => {
    const start = src.indexOf(`function ${name}(`);
    assert.ok(start >= 0, name);
    return src.slice(start, src.indexOf("\n}\n", start));
  };
  for (const name of ["Miner", "CanaryBird", "OmenOre"]) {
    assert.deepEqual(bodyOf(name).match(/"#[0-9a-fA-F]{3,6}"/g) ?? [], [], name);
  }
  const tones = [...src.matchAll(/tone: ([^,]+),/g)].map((m) => m[1]);
  assert.ok(tones.length >= 6);
  for (const tone of tones) assert.ok(tone.startsWith("WORLD.") || tone.startsWith('"var(--mine-'), tone);
});
