import assert from "node:assert/strict";
import test from "node:test";

import {
  RARITY_LOOKS,
  displayRank,
  findDisplayRank,
  rarityRank,
  starDelaySec,
} from "../lib/rarity.js";
import { RESOURCE_ORES, SPECIMENS } from "../lib/mining.js";

test("レアリティ：★1〜5 が N / R / SR / SSR / UR に対応し、光の柱は SR 以上・縁の光は SSR 以上", () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5].map((r) => RARITY_LOOKS[r].label),
    ["N", "R", "SR", "SSR", "UR"],
  );
  assert.deepEqual([1, 2, 3, 4, 5].map((r) => RARITY_LOOKS[r].pillar), [false, false, true, true, true]);
  assert.deepEqual([1, 2, 3, 4, 5].map((r) => RARITY_LOOKS[r].shine), [false, false, false, true, true]);
  assert.equal(RARITY_LOOKS[5].rainbow, true);
});

test("レアリティ：範囲外の星は 1〜5 に丸める", () => {
  assert.equal(rarityRank(0), 1);
  assert.equal(rarityRank(9), 5);
  assert.equal(rarityRank(Number.NaN), 1);
});

test("レアリティ：資源鉱石は星のまま、標本は SR 以上に引き上げる", () => {
  for (const ore of RESOURCE_ORES) {
    assert.equal(findDisplayRank({ kind: "resource", ore, amount: 1, tier: "small", isNew: false }), ore.rarity);
  }
  const shallow = SPECIMENS.find((s) => s.stratum === 0);
  const deepest = SPECIMENS.find((s) => s.stratum === 4);
  assert.equal(findDisplayRank({ kind: "specimen", specimen: shallow, isNew: true }), 3);
  assert.equal(findDisplayRank({ kind: "specimen", specimen: deepest, isNew: true }), 5);
  assert.equal(displayRank(2, true), 3);
  assert.equal(displayRank(2, false), 2);
});

test("レアリティ：星は一定の間隔で1つずつ点く", () => {
  assert.ok(starDelaySec(0) > 0);
  assert.ok(starDelaySec(4) > starDelaySec(3));
  assert.equal(
    Math.round((starDelaySec(2) - starDelaySec(1)) * 1000),
    Math.round((starDelaySec(1) - starDelaySec(0)) * 1000),
  );
});
