import assert from "node:assert/strict";
import test from "node:test";

import {
  isRetained,
  countRetained,
  countRetentionGain,
  getRetentionLevel,
  countRetentionLevels,
  RETENTION_LEVELS,
  isRetentionMoment,
  newerStat,
  statAfterAnswer,
  isKnownOnFirstSight,
} from "../lib/retention.js";
import { hasRecoveredFromMistakes } from "../lib/flashWeight.js";

test("定着の判定には正解2回以上が要る（1回はまぐれと区別できない）", () => {
  assert.equal(isRetained({ correct: 0, wrong: 0 }), false);
  assert.equal(isRetained({ correct: 1, wrong: 0 }), false);
  assert.equal(isRetained({ correct: 2, wrong: 0 }), true);
  assert.equal(isRetained(undefined), false);
});

test("誤答があっても、誤答の2倍以上正解していれば定着", () => {
  assert.equal(isRetained({ correct: 2, wrong: 1 }), true);
  assert.equal(isRetained({ correct: 3, wrong: 2 }), false);
  assert.equal(isRetained({ correct: 4, wrong: 2 }), true);
});

test("定着ラインは苦手フラッシュの卒業ラインと食い違わない", () => {
  // 苦手フラッシュを卒業していない語が定着に数えられると、
  // 「苦手なのに定着済み」という矛盾した表示になる。
  for (const stat of [
    { correct: 0, wrong: 3 },
    { correct: 2, wrong: 3 },
    { correct: 5, wrong: 3 },
    { correct: 6, wrong: 3 },
  ]) {
    if (!hasRecoveredFromMistakes(stat)) {
      assert.equal(isRetained(stat), false, JSON.stringify(stat));
    }
  }
});

test("countRetained は渡された添字の語だけを数える", () => {
  const stats = [
    { correct: 5, wrong: 0 }, // 定着
    { correct: 1, wrong: 0 }, // 未定着
    { correct: 4, wrong: 1 }, // 定着
    { correct: 0, wrong: 4 }, // 未定着
  ];
  assert.equal(countRetained([0, 1, 2, 3], stats), 2);
  assert.equal(countRetained([1, 3], stats), 0);
  assert.equal(countRetained([], stats), 0);
});

test("正解して定着ラインを越えた語だけが増分に数えられる", () => {
  const gain = countRetentionGain([
    // (1,0) → (2,0)：定着した
    { id: "a", correct: true, previousCorrect: 1, previousWrong: 0 },
    // (5,0) → (6,0)：もともと定着済みなので増分ではない
    { id: "b", correct: true, previousCorrect: 5, previousWrong: 0 },
    // (0,0) → (1,0)：まだ正解1回なので定着していない
    { id: "c", correct: true, previousCorrect: 0, previousWrong: 0 },
  ]);
  assert.equal(gain, 1);
});

test("定着から外れた語はマイナスに数える", () => {
  // (2,1) は定着（2 >= 1*2）だが、落として (2,2) になると外れる
  const gain = countRetentionGain([
    { id: "a", correct: false, previousCorrect: 2, previousWrong: 1 },
  ]);
  assert.equal(gain, -1);
});

test("定着済みの語を1問落としただけでは外れない", () => {
  const gain = countRetentionGain([
    { id: "a", correct: false, previousCorrect: 5, previousWrong: 1 },
  ]);
  assert.equal(gain, 0);
});

test("増えた語と外れた語は相殺される", () => {
  const gain = countRetentionGain([
    { id: "a", correct: true, previousCorrect: 1, previousWrong: 0 },   // +1
    { id: "b", correct: false, previousCorrect: 2, previousWrong: 1 },  // -1
    { id: "c", correct: true, previousCorrect: 1, previousWrong: 0 },   // +1
  ]);
  assert.equal(gain, 1);
});

test("同じ語に複数回答えても二重に数えない", () => {
  const gain = countRetentionGain([
    { id: "a", correct: true, previousCorrect: 1, previousWrong: 0 }, // (1,0)→(2,0)
    { id: "a", correct: true, previousCorrect: 2, previousWrong: 0 }, // (2,0)→(3,0)
  ]);
  assert.equal(gain, 1);
});

test("回答がなければ増減は0", () => {
  assert.equal(countRetentionGain(null), 0);
  assert.equal(countRetentionGain([]), 0);
});

test("定着レベルは正解数で緩やかに6段階（未出題含む）へ進む", () => {
  assert.equal(getRetentionLevel(undefined), 0);
  assert.equal(getRetentionLevel({ correct: 0, wrong: 0 }), 0);
  assert.equal(getRetentionLevel({ correct: 1, wrong: 0 }), 2);
  assert.equal(getRetentionLevel({ correct: 2, wrong: 0 }), 3);
  assert.equal(getRetentionLevel({ correct: 3, wrong: 0 }), 3);
  assert.equal(getRetentionLevel({ correct: 4, wrong: 0 }), 4);
  assert.equal(getRetentionLevel({ correct: 7, wrong: 0 }), 4);
  assert.equal(getRetentionLevel({ correct: 8, wrong: 0 }), 5);
});

test("出題されたが1問も正解できていない語はLv.1。未出題とは区別する", () => {
  assert.equal(getRetentionLevel({ correct: 0, wrong: 1 }), 1);
  assert.equal(getRetentionLevel({ correct: 0, wrong: 5 }), 1);
});

test("最終段階（Lv.5）は誤答からの回復も必須", () => {
  // 正解8回以上あっても、誤答に対して十分回復していなければ Lv.4 に留まる
  assert.equal(getRetentionLevel({ correct: 8, wrong: 10 }), 4);
  assert.equal(getRetentionLevel({ correct: 20, wrong: 10 }), 5);
});

test("RETENTION_LEVELS は 未出題・Lv.1〜Lv.5 の6段階を順番どおりに持つ", () => {
  assert.deepEqual(
    RETENTION_LEVELS.map((l) => l.level),
    [0, 1, 2, 3, 4, 5],
  );
  assert.deepEqual(
    RETENTION_LEVELS.map((l) => l.label),
    ["未出題", "Lv.1", "Lv.2", "Lv.3", "Lv.4", "Lv.5"],
  );
});

test("countRetentionLevels は渡された添字の語だけをレベル別に数える", () => {
  const stats = [
    { correct: 0, wrong: 0 }, // 未出題
    { correct: 0, wrong: 2 }, // Lv.1
    { correct: 1, wrong: 0 }, // Lv.2
    { correct: 2, wrong: 0 }, // Lv.3
    { correct: 5, wrong: 0 }, // Lv.4
    { correct: 8, wrong: 0 }, // Lv.5
  ];
  assert.deepEqual(countRetentionLevels([0, 1, 2, 3, 4, 5], stats), [1, 1, 1, 1, 1, 1]);
  assert.deepEqual(countRetentionLevels([0, 5], stats), [1, 0, 0, 0, 0, 1]);
  assert.deepEqual(countRetentionLevels([], stats), [0, 0, 0, 0, 0, 0]);
});

// ── 定着の瞬間（石板の「定着！」の札） ───────────────────────────────────────

test("記述式の正解で isRetained が偽から真に変わったときだけ「定着！」", () => {
  // 正解1回 → 2回で定着
  assert.equal(isRetentionMoment({ correct: 1, wrong: 0 }, true), true);
  // 誤答1回あり：正解1 → 2 で誤答の2倍に届いて定着
  assert.equal(isRetentionMoment({ correct: 1, wrong: 1 }, true), true);
  // 誤答2回あり：正解3 → 4 で定着（3 では届かない）
  assert.equal(isRetentionMoment({ correct: 2, wrong: 2 }, true), false);
  assert.equal(isRetentionMoment({ correct: 3, wrong: 2 }, true), true);
});

test("初めての正解（正解1回）はまだ定着ではない", () => {
  assert.equal(isRetentionMoment(undefined, true), false);
  assert.equal(isRetentionMoment({ correct: 0, wrong: 0 }, true), false);
  assert.equal(isRetentionMoment({ correct: 0, wrong: 1 }, true), false);
});

test("すでに定着している語の正解では出さない（定着し直しではない）", () => {
  assert.equal(isRetentionMoment({ correct: 2, wrong: 0 }, true), false);
  assert.equal(isRetentionMoment({ correct: 9, wrong: 1 }, true), false);
});

test("不正解では出さない", () => {
  assert.equal(isRetentionMoment({ correct: 1, wrong: 0 }, false), false);
  assert.equal(isRetentionMoment({ correct: 2, wrong: 0 }, false), false);
});

test("4択の正解では出さない（4択は定着として数えない）", () => {
  assert.equal(isRetentionMoment({ correct: 1, wrong: 0 }, true, true), false);
  assert.equal(isRetentionMoment({ correct: 3, wrong: 2 }, true, true), false);
});

test("定着の瞬間は isRetained の前後の差と一致する（新しい定義を作らない）", () => {
  for (let correct = 0; correct <= 10; correct += 1) {
    for (let wrong = 0; wrong <= 5; wrong += 1) {
      const before = { correct, wrong };
      const expected = !isRetained(before) && isRetained({ correct: correct + 1, wrong });
      assert.equal(isRetentionMoment(before, true), expected, JSON.stringify(before));
    }
  }
});

test("statAfterAnswer は4択の正解だけ数えず、4択の誤答は誤答として数える", () => {
  assert.deepEqual(statAfterAnswer({ correct: 1, wrong: 0 }, true), { correct: 2, wrong: 0 });
  assert.deepEqual(statAfterAnswer({ correct: 1, wrong: 0 }, false), { correct: 1, wrong: 1 });
  assert.deepEqual(statAfterAnswer({ correct: 1, wrong: 0 }, true, true), { correct: 1, wrong: 0 });
  assert.deepEqual(statAfterAnswer({ correct: 1, wrong: 0 }, false, true), { correct: 1, wrong: 1 });
  assert.deepEqual(statAfterAnswer(undefined, true), { correct: 1, wrong: 0 });
});

test("newerStat は回答を多く積んでいるほうを返す（10問の締めより先に進んだ統計を拾う）", () => {
  const saved = { correct: 1, wrong: 0 };
  const live = { correct: 1, wrong: 1 };
  assert.equal(newerStat(live, saved), live);
  assert.equal(newerStat(saved, live), live);
  // 同数なら先に渡したほう
  const same = { correct: 1, wrong: 0 };
  assert.equal(newerStat(saved, same), saved);
  assert.equal(newerStat(undefined, saved), saved);
  assert.equal(newerStat(saved, undefined), saved);
  assert.equal(newerStat(undefined, undefined), undefined);
});

test("締めの前に同じ語を2回答えても、定着の瞬間は1回だけ", () => {
  // 保存済みの統計は正解1回のまま（10問の締めがまだ）
  const saved = { correct: 1, wrong: 0 };
  let live;
  const moments = [];
  for (const correct of [true, true]) {
    const before = newerStat(live, saved);
    live = statAfterAnswer(before, correct);
    moments.push(isRetentionMoment(before, correct));
  }
  assert.deepEqual(moments, [true, false]);
});

test("初見で即答した既知の語（正解1回・誤答なし・連続3）は、正解1回でも定着に数える", () => {
  const known = { correct: 1, wrong: 0, correctStreak: 3 };
  assert.equal(isKnownOnFirstSight(known), true);
  assert.equal(isRetained(known), true);
  // Lv.3（正解2〜3回ぶん）から始める。苦手（Lv.1〜2）には数えない
  assert.equal(getRetentionLevel(known), 3);
});

test("既知の語でも、あとで間違えれば通常の基準に戻る／ふつうの1回正解は定着にしない", () => {
  assert.equal(isKnownOnFirstSight({ correct: 1, wrong: 0, correctStreak: 1 }), false);
  assert.equal(isRetained({ correct: 1, wrong: 0, correctStreak: 1 }), false);
  assert.equal(isKnownOnFirstSight({ correct: 1, wrong: 1, correctStreak: 3 }), false);
  assert.equal(isRetained({ correct: 1, wrong: 1, correctStreak: 0 }), false);
  assert.equal(isKnownOnFirstSight(undefined), false);
});

test("「定着！」の札は既知の語では出さない（初見即答のたびに出て埋もれるため）", () => {
  assert.equal(isRetentionMoment(undefined, true), false);
});
