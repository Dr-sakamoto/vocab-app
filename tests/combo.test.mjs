import assert from "node:assert/strict";
import test from "node:test";

import { comboOf, comboStage, isComboMilestone } from "../lib/combo.js";

const ok = { outcome: { correct: true } };
const ng = { outcome: { correct: false } };
const pending = { outcome: null };

test("連続正解：正解で伸び、不正解で0に戻る。採点待ちは飛ばす", () => {
  assert.equal(comboOf([]), 0);
  assert.equal(comboOf([ok, ok, ok]), 3);
  assert.equal(comboOf([ok, ok, ng, ok]), 1);
  assert.equal(comboOf([ok, pending, ok]), 2);
  assert.equal(comboOf([ok, ok, ng]), 0);
});

test("連続正解：4択の正解は数えないが、途切れもさせない", () => {
  const choice = { outcome: { correct: true }, byChoice: true };
  assert.equal(comboOf([ok, choice, ok]), 2);
  assert.equal(comboOf([ok, { outcome: { correct: false }, byChoice: true }, ok]), 1);
});

test("札の段と節目", () => {
  assert.deepEqual([0, 2, 3, 4, 5, 9, 10, 19, 20, 50].map(comboStage), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  assert.deepEqual(
    [3, 5, 6, 10, 15, 20, 25, 30].map(isComboMilestone),
    [false, true, false, true, false, true, false, true],
  );
});
