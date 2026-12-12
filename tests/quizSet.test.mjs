import assert from "node:assert/strict";
import test from "node:test";

import { applySetToStats, summarizeSet, trimChunkBounds } from "../lib/quizSet.js";

// 10問を一枚の小テストとして扱うときの集計。窓の進行（巡回）は
// tests/quizPaging.test.mjs のほう。

function entry({ poolIndex = 0, id = "w", committed = false, correct = null } = {}) {
  return {
    poolIndex,
    item: { id, target: id, partOfSpeech: "noun", answers: ["訳"] },
    input: "",
    committed,
    outcome:
      correct === null
        ? null
        : {
            status: correct ? "exact" : "wrong",
            correct,
            normalizedAnswers: ["訳"],
            posViolation: null,
            aiFeedback: null,
          },
  };
}

test("正解数とセット内の最長連続正解を数える", () => {
  const entries = [
    entry({ poolIndex: 0, id: "a", correct: true }),
    entry({ poolIndex: 1, id: "b", correct: true }),
    entry({ poolIndex: 2, id: "c", correct: false }),
    entry({ poolIndex: 3, id: "d", correct: true }),
    entry({ poolIndex: 4, id: "e", correct: true }),
    entry({ poolIndex: 5, id: "f", correct: true }),
  ];
  const stats = entries.map(() => ({ correct: 0, wrong: 0 }));

  const { score, bestStreak, answers } = summarizeSet(entries, stats);
  assert.equal(score, 5);
  assert.equal(bestStreak, 3);
  assert.equal(answers.length, 6);
});

test("採点が返っていない設問は不正解として畳み込む", () => {
  const entries = [entry({ correct: true }), entry({ poolIndex: 1, correct: null })];
  const stats = [
    { correct: 0, wrong: 0 },
    { correct: 0, wrong: 0 },
  ];
  const { score, answers } = summarizeSet(entries, stats);
  assert.equal(score, 1);
  assert.equal(answers[1].correct, false);
});

test("previousCorrect / previousWrong はセット開始時点の統計を持つ", () => {
  // 定着ドーナツの増減はこの値との差で出る。セット中に書き換えない。
  const entries = [
    entry({ poolIndex: 2, id: "c", correct: true }),
    entry({ poolIndex: 5, id: "f", correct: false }),
  ];
  const stats = [];
  stats[2] = { correct: 4, wrong: 1 };
  stats[5] = { correct: 0, wrong: 3 };

  const { answers } = summarizeSet(entries, stats);
  assert.deepEqual(answers[0], {
    id: "c",
    correct: true,
    previousCorrect: 4,
    previousWrong: 1,
  });
  assert.deepEqual(answers[1], {
    id: "f",
    correct: false,
    previousCorrect: 0,
    previousWrong: 3,
  });
});

test("統計を持たない語（初出）は 0 から数える", () => {
  const { answers } = summarizeSet([entry({ poolIndex: 9, id: "new", correct: true })], []);
  assert.equal(answers[0].previousCorrect, 0);
  assert.equal(answers[0].previousWrong, 0);
});

test("全問不正解でも最長連続正解は 0 で落ち着く", () => {
  const entries = [entry({ correct: false }), entry({ poolIndex: 1, correct: false })];
  const { score, bestStreak } = summarizeSet(entries, []);
  assert.equal(score, 0);
  assert.equal(bestStreak, 0);
});

test("セットの回答を統計へ畳み込む（正誤カウントと分散学習の状態）", () => {
  const stats = [
    { correct: 1, wrong: 0, correctStreak: 1 },
    { correct: 0, wrong: 2, correctStreak: 0 },
  ];
  const entries = [
    entry({ poolIndex: 0, committed: true, correct: true }),
    entry({ poolIndex: 1, committed: true, correct: false }),
  ];

  const next = applySetToStats(entries, stats, 1_700_000_000_000);

  assert.equal(next[0].correct, 2);
  assert.equal(next[0].correctStreak, 2, "連続正解が伸びていない");
  assert.equal(next[1].wrong, 3);
  assert.equal(next[1].correctStreak, 0);
  assert.equal(next[0].lastAnswered, 1_700_000_000_000);
});

test("畳み込みは元の配列を書き換えない", () => {
  // 解放の判定と保存で同じ結果を2回作るので、元を汚すと2回目がズレる
  const stats = [{ correct: 1, wrong: 0 }];
  const entries = [entry({ poolIndex: 0, committed: true, correct: true })];

  applySetToStats(entries, stats);

  assert.equal(stats[0].correct, 1);
});

test("未回答（採点なし）の設問は誤答として畳み込む", () => {
  const entries = [entry({ poolIndex: 0, committed: true })];
  const next = applySetToStats(entries, [{ correct: 0, wrong: 0 }]);
  assert.equal(next[0].wrong, 1);
});

test("想起に時間がかかった正解は連続正解を伸ばさない", () => {
  const stats = [
    { correct: 2, wrong: 0, correctStreak: 2 },
    { correct: 2, wrong: 0, correctStreak: 2 },
  ];
  const entries = [
    { ...entry({ poolIndex: 0, committed: true, correct: true }), recallMs: 1_200 },
    { ...entry({ poolIndex: 1, committed: true, correct: true }), recallMs: 9_000 },
  ];

  const next = applySetToStats(entries, stats, 1_700_000_000_000);

  assert.equal(next[0].correctStreak, 3, "すぐ思い出せた語は伸びる");
  assert.equal(next[1].correctStreak, 2, "迷った語は据え置き");
  assert.equal(next[1].correct, 3);
});

// ── 小テスト（lib/miniTest.ts）の区切りの石板と、ループの出し直し ───────────
const flavor = () => ({
  poolIndex: -1,
  item: { id: "flavor:1", target: "", partOfSpeech: "", answers: [] },
  input: "",
  committed: true,
  outcome: null,
  flavor: { title: "第1セット クリア", note: "確認テスト" },
});

test("フレーバーテキストの石板は集計にも統計にも数えない", () => {
  const entries = [entry({ poolIndex: 0, id: "a", committed: true, correct: true }), flavor()];
  const summary = summarizeSet(entries, []);
  assert.equal(summary.answers.length, 1);
  assert.equal(summary.score, 1);
  const next = applySetToStats(entries, [undefined]);
  assert.equal(next.length, 1);
  assert.equal(next[0].correct, 1);
});

test("小テストのループで出し直した設問は統計に数えない（最初の回答だけを数える）", () => {
  const first = entry({ poolIndex: 0, id: "a", committed: true, correct: false });
  const again = { ...entry({ poolIndex: 0, id: "a", committed: true, correct: true }), retry: true };
  const next = applySetToStats([first, again], [undefined]);
  assert.equal(next[0].correct, 0);
  assert.equal(next[0].wrong, 1);
  assert.equal(summarizeSet([first, again], []).answers.length, 1);
});

test("答案を切り詰めたら、締めの範囲も切った位置で閉じる", () => {
  const bounds = [
    { start: 0, end: 10 },
    { start: 10, end: 20 },
    { start: 20, end: 30 },
  ];
  assert.deepEqual(trimChunkBounds(bounds, 13), [
    { start: 0, end: 10 },
    { start: 10, end: 13 },
  ]);
  assert.deepEqual(trimChunkBounds(bounds, 10), [{ start: 0, end: 10 }]);
  assert.deepEqual(trimChunkBounds(bounds, 40), bounds);
});
