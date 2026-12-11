import assert from "node:assert/strict";
import test from "node:test";
import { buildPoolMap } from "../lib/poolMap.ts";
import { POOL_TIERS } from "../lib/poolTier.ts";

const TOTAL = 3434;
const ordered = Array.from({ length: TOTAL }, (_, i) => i);
const empty = () => Array.from({ length: TOTAL }, () => ({ correct: 0, wrong: 0 }));

test("層は Stage 1 から順に並び、収録語全体をすき間なく分ける", () => {
  const map = buildPoolMap(ordered, 113, empty());
  assert.equal(map.strata.length, POOL_TIERS.length);
  assert.deepEqual(
    map.strata.map((s) => s.tier.label),
    [...POOL_TIERS].reverse().map((t) => t.label),
  );
  assert.equal(map.strata[0].from, 0);
  for (let i = 1; i < map.strata.length; i += 1) {
    const prev = map.strata[i - 1];
    assert.equal(map.strata[i].from, prev.from + prev.size);
  }
  assert.equal(map.strata.reduce((sum, s) => sum + s.size, 0), TOTAL);
});

test("層の中の語は定着・学習中・未出題・未解放のどれか1つに数える", () => {
  const stats = empty();
  stats[0] = { correct: 3, wrong: 0 }; // 定着
  stats[1] = { correct: 1, wrong: 1 }; // 学習中
  stats[3400] = { correct: 0, wrong: 1 }; // 解放前だが挑戦済み＝学習中
  const map = buildPoolMap(ordered, 113, stats);
  for (const s of map.strata) {
    assert.equal(s.retained + s.learning + s.untouched + s.locked, s.size);
  }
  assert.equal(map.strata[0].retained, 1);
  assert.equal(map.strata[0].learning, 1);
  assert.equal(map.strata.at(-1).learning, 1);
  assert.equal(map.strata[1].untouched, 103); // Stage 2 は 10〜112 語目がすべて解放済み
  assert.equal(map.strata[2].locked, map.strata[2].size);
});

test("今ここは解放の先端がある層。ちょうど境目なら上の層の底", () => {
  const atBoundary = buildPoolMap(ordered, 113, empty());
  assert.deepEqual(
    atBoundary.strata.filter((s) => s.current).map((s) => s.tier.label),
    ["Stage 2"],
  );
  const inside = buildPoolMap(ordered, 200, empty());
  assert.deepEqual(inside.strata.filter((s) => s.current).map((s) => s.tier.label), ["Stage 3"]);
  const all = buildPoolMap(ordered, TOTAL, empty());
  assert.deepEqual(all.strata.filter((s) => s.current).map((s) => s.tier.label), ["Stage 10"]);
});
