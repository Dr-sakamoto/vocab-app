import assert from "node:assert/strict";
import test from "node:test";

import { interleaveReask, pickReaskIndices, REASK_MAX_PER_SET } from "../lib/reask.js";
import { isLapLocked } from "../lib/lapOrder.js";
import { GAME } from "../lib/constants.js";

const ok = (poolIndex) => ({ poolIndex, outcome: { correct: true } });
const ng = (poolIndex) => ({ poolIndex, outcome: { correct: false } });
const pending = (poolIndex) => ({ poolIndex, outcome: null });

test("出し直し：落とした語を落とした順に拾い、正解・採点待ちは拾わない", () => {
  assert.deepEqual(pickReaskIndices([ok(1), ng(2), pending(3), ng(4), ok(5)]), [2, 4]);
});

test("出し直し：落としたあとにもう出した語（出し直し済み・採点待ち）は拾わない", () => {
  assert.deepEqual(pickReaskIndices([ng(2), ok(5), ok(2)]), []);
  assert.deepEqual(pickReaskIndices([ng(2), ok(5), pending(2)]), []);
});

test("出し直し：出し直した語をまた落とせば、もう一度拾う（1語は1回だけ）", () => {
  assert.deepEqual(pickReaskIndices([ng(2), ok(5), ng(2)]), [2]);
});

test("出し直し：1セットに入れ直すのは上限まで", () => {
  const entries = [ng(1), ng(2), ng(3), ng(4), ng(5)];
  assert.equal(pickReaskIndices(entries).length, REASK_MAX_PER_SET);
  assert.deepEqual(pickReaskIndices(entries, 2), [1, 2]);
  assert.deepEqual(pickReaskIndices(entries, 0), []);
});

test("出し直しは先頭に固めず散らし、ほかの語の順番は変えない", () => {
  const others = [10, 11, 12, 13, 14, 15, 16];
  const result = interleaveReask(others, [1, 2, 3]);
  assert.equal(result.length, 10);
  assert.deepEqual(
    result.filter((i) => i >= 10),
    others,
  );
  const positions = [1, 2, 3].map((i) => result.indexOf(i));
  assert.deepEqual(positions, [2, 4, 7]);
  assert.notEqual(result[0], 1, "先頭には置かない");
});

test("出し直しが無ければそのまま。ほかの語が足りなくても全部並べる", () => {
  assert.deepEqual(interleaveReask([1, 2, 3], []), [1, 2, 3]);
  assert.deepEqual(interleaveReask([], [7, 8]), [7, 8]);
  assert.deepEqual(interleaveReask([5], [7, 8]).sort(), [5, 7, 8]);
});

test("シャッフル周回は使わず、最初から解放プールで出題する", () => {
  assert.equal(GAME.LAP_LOCK_COUNT, 0);
  assert.equal(isLapLocked({ seed: 1, lap: 0, cursor: 0 }, GAME.LAP_LOCK_COUNT), false);
});
