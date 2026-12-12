import assert from "node:assert/strict";
import test from "node:test";

import {
  ACTIVE_LEARNING_MAX,
  composeSet,
  isLearning,
  newWordQuota,
} from "../lib/setComposer.js";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 100 * DAY;

/** 乱数を固定した組み立て。難易度の順位は添字そのまま */
function compose(overrides) {
  let seed = 1;
  return composeSet({
    pool: [],
    stats: [],
    difficultyRank: (i) => i,
    excluded: [],
    reask: [],
    accuracy: 1,
    size: 10,
    now: NOW,
    random: () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    },
    ...overrides,
  });
}

const range = (from, to) => Array.from({ length: to - from }, (_, k) => from + k);
const learning = (lastAnswered) => ({ correct: 0, wrong: 1, lastAnswered, correctStreak: 0 });
const stable = { correct: 3, wrong: 0, lastAnswered: NOW - 30 * DAY, correctStreak: 3 };

test("新しい語の数：正答率が高いほど多く、6割を切ったら足さない", () => {
  assert.equal(newWordQuota(1), 4);
  assert.equal(newWordQuota(0.9), 4);
  assert.equal(newWordQuota(0.85), 3);
  assert.equal(newWordQuota(0.8), 3);
  assert.equal(newWordQuota(0.75), 2);
  assert.equal(newWordQuota(0.7), 2);
  assert.equal(newWordQuota(0.65), 1);
  assert.equal(newWordQuota(0.6), 1);
  assert.equal(newWordQuota(0.59), 0);
});

test("学習中：連続2回正解するまで。連続正解数の無い古いデータは定着済みかで見る", () => {
  assert.equal(isLearning(undefined), false);
  assert.equal(isLearning({ correct: 0, wrong: 0 }), false);
  assert.equal(isLearning({ correct: 1, wrong: 0, correctStreak: 1 }), true);
  assert.equal(isLearning({ correct: 5, wrong: 2, correctStreak: 2 }), false);
  assert.equal(isLearning({ correct: 3, wrong: 0 }), false);
  assert.equal(isLearning({ correct: 0, wrong: 2 }), true);
});

test("始めたばかり（答えた語が無い）なら、やさしい順に10語取り込む", () => {
  const plan = compose({ pool: range(0, 113) });
  assert.equal(plan.indices.length, 10);
  assert.deepEqual([...plan.intake].sort((a, b) => a - b), range(0, 10));
});

test("復習が足りていれば、新しい語は正答率で決まる数だけ、難易度順に足す", () => {
  const stats = [];
  for (const i of range(50, 80)) stats[i] = stable;
  const pool = [...range(0, 20), ...range(50, 80)];
  assert.deepEqual(compose({ pool, stats, accuracy: 1 }).intake, [0, 1, 2, 3]);
  assert.deepEqual(compose({ pool, stats, accuracy: 0.8 }).intake, [0, 1, 2]);
  assert.deepEqual(compose({ pool, stats, accuracy: 0.7 }).intake, [0, 1]);
  assert.deepEqual(compose({ pool, stats, accuracy: 0.5 }).intake, []);
  assert.equal(compose({ pool, stats, accuracy: 0.5 }).indices.length, 10);
});

test("覚えかけの語が枠（20語）に達していれば、正答率が高くても新しい語を足さない", () => {
  const stats = [];
  for (const i of range(100, 100 + ACTIVE_LEARNING_MAX)) stats[i] = learning(NOW - i);
  const pool = [...range(0, 10), ...range(100, 100 + ACTIVE_LEARNING_MAX)];
  const plan = compose({ pool, stats, accuracy: 1 });
  assert.deepEqual(plan.intake, []);
  assert.ok(plan.indices.every((i) => i >= 100));
});

test("覚えかけの語が枠より多いあいだは、最近答えた20語だけを出し、空きが出たら次の語が入る", () => {
  const stats = [];
  // 最近答えた20語と、だいぶ前に1回落としただけの語（シャッフル周回の名残り）
  for (const i of range(200, 220)) stats[i] = learning(NOW - 1000);
  for (const i of [5, 40]) stats[i] = learning(undefined);
  for (const i of range(300, 330)) stats[i] = stable;
  const pool = [5, 40, 10, ...range(200, 220), ...range(300, 330)];
  const full = compose({ pool, stats, accuracy: 1 });
  assert.deepEqual(full.intake, [], "枠が埋まっているので新しい語（10）は足さない");
  assert.ok(!full.indices.includes(5) && !full.indices.includes(40) && !full.indices.includes(10));

  // 枠の1語が復習へ上がると、あふれた語のうちやさしい 5 が枠へ入る（40 はまだ）
  stats[200] = stable;
  // 問題数を枠と同じ20にすると、枠の語がちょうど全部出る
  // （復習の語は外して、枠の語だけを見る）
  const learningPool = [5, 40, 10, ...range(201, 220)];
  const plan = compose({ pool: learningPool, stats, accuracy: 0.5, size: ACTIVE_LEARNING_MAX });
  assert.ok(plan.indices.includes(5), "空いた枠に入った語は出る");
  assert.ok(!plan.indices.includes(40) && !plan.indices.includes(10));
});

test("入れ直しは必ず入り、外した語は出さず、同じ語は1セットに1回だけ", () => {
  const stats = [];
  for (const i of range(0, 40)) stats[i] = stable;
  stats[7] = learning(NOW - 1);
  const plan = compose({ pool: range(0, 60), stats, reask: [7], excluded: range(0, 20) });
  assert.ok(plan.indices.includes(7));
  assert.ok(plan.indices.every((i) => i === 7 || i >= 20));
  assert.equal(new Set(plan.indices).size, plan.indices.length);
  assert.equal(plan.indices.length, 10);
});

test("出せる語が少なければ、ある分だけ返す", () => {
  const plan = compose({ pool: [1, 2, 3] });
  assert.deepEqual([...plan.indices].sort(), [1, 2, 3]);
});

test("並べ方：外しやすい語（入れ直し・新しい語・覚えかけ）を復習の語の間に散らし、続けない", async () => {
  const { arrangeSet } = await import("../lib/setComposer.js");
  const stats = [];
  for (const i of range(0, 6)) stats[i] = stable;
  stats[10] = learning(NOW - 1);
  stats[11] = learning(NOW - 1);
  const result = arrangeSet([0, 1, 2, 10, 3, 4, 5], [20], [11], stats);
  assert.equal(result.length, 9);
  const hard = new Set([10, 11, 20]);
  for (let k = 1; k < result.length; k += 1) {
    assert.ok(!(hard.has(result[k]) && hard.has(result[k - 1])), `続いている: ${result}`);
  }
  assert.ok(!hard.has(result[0]), "先頭は正解しやすい語から");
});

test("並べ方：外しやすい語が多いときは復習の語を等間隔に挟み、入れ直しを先頭にしない", async () => {
  const { arrangeSet } = await import("../lib/setComposer.js");
  const stats = [];
  stats[0] = stable;
  for (const i of range(10, 16)) stats[i] = learning(NOW - 1);
  const result = arrangeSet([0, 10, 11, 12, 13], [20, 21], [14, 15], stats);
  assert.equal(result.length, 9);
  assert.equal(new Set(result).size, 9);
  assert.ok(![14, 15].includes(result[0]));
  assert.notEqual(result.indexOf(0), 0);
});
