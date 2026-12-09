import assert from "node:assert/strict";
import test from "node:test";

import { CHOICE_COUNT, buildChoices, isCorrectChoice } from "../lib/choiceQuestion.js";
import { applySetToStats, summarizeSet } from "../lib/quizSet.js";
import { countRetentionGain } from "../lib/retention.js";
import { normalizeAnswerStyle } from "../lib/answerStyle.js";

// 4択モード（CLAUDE.md「4択モード」）。スマホで量をこなす補助で、正解は定着として数えない。

const item = (id, partOfSpeech, answers) => ({ id, target: id, partOfSpeech, answers });

const POOL = [
  item("negotiate", "verb", ["交渉する"]),
  item("contract", "noun", ["契約", "契約書"]),
  item("agree", "verb", ["同意する"]),
  item("refuse", "verb", ["拒否する"]),
  item("deny", "verb", ["否定する"]),
  item("promote", "verb", ["昇進させる"]),
  item("happy", "adjective", ["幸せな"]),
  item("deal", "noun", ["取引"]),
];

/** 決まった列を返す乱数（テストを再現できるように） */
function seq(...values) {
  let i = 0;
  return () => values[i++ % values.length];
}

test("正解1つと紛らわしい訳語3つの4択を作る", () => {
  const choices = buildChoices(POOL[0], POOL, seq(0.1, 0.5, 0.9, 0.3));
  assert.equal(choices.length, CHOICE_COUNT);
  assert.ok(choices.includes("交渉する"));
  assert.equal(new Set(choices).size, CHOICE_COUNT, "同じ訳語は2つ並べない");
});

test("選択肢は同じ品詞の語から先に選ぶ（形で見分けがつかないように）", () => {
  const choices = buildChoices(POOL[0], POOL, seq(0.2, 0.7, 0.4));
  const verbs = new Set(POOL.filter((v) => v.partOfSpeech === "verb").map((v) => v.answers[0]));
  for (const choice of choices) assert.ok(verbs.has(choice), `${choice} は動詞の訳`);
});

test("紛らわしい語の訳があれば選択肢に必ず入れる", () => {
  const choices = buildChoices(POOL[0], POOL, seq(0.5), "仲裁する");
  assert.ok(choices.includes("仲裁する"));
});

test("正解の別訳と同じ訳語は外す（正解が2つにならない）", () => {
  const pool = [...POOL, item("agreement", "noun", ["契約書"])];
  for (let i = 0; i < 20; i += 1) {
    const choices = buildChoices(pool[1], pool, seq(i / 20, 0.3, 0.8));
    assert.equal(choices.filter((c) => c === "契約" || c === "契約書").length, 1);
  }
});

test("同じ品詞の語が足りなければ品詞を問わず埋める", () => {
  const choices = buildChoices(POOL[6], POOL, seq(0.5));
  assert.equal(choices.length, CHOICE_COUNT);
  assert.ok(choices.includes("幸せな"));
});

test("収録語が少なければ作れたぶんだけ返す", () => {
  const choices = buildChoices(POOL[0], POOL.slice(0, 2), seq(0.5));
  assert.deepEqual([...choices].sort(), ["交渉する", "契約"].sort());
});

test("正解の別訳を選んでも正解", () => {
  assert.equal(isCorrectChoice(POOL[1], "契約書"), true);
  assert.equal(isCorrectChoice(POOL[1], "取引"), false);
  assert.equal(isCorrectChoice(POOL[1], ""), false);
});

function graded({ poolIndex, correct, byChoice }) {
  return {
    poolIndex,
    item: POOL[poolIndex],
    input: "",
    committed: true,
    ...(byChoice ? { byChoice: true } : {}),
    outcome: {
      status: correct ? (byChoice ? "choice" : "exact") : "wrong",
      correct,
      normalizedAnswers: POOL[poolIndex].answers,
      posViolation: null,
      aiFeedback: null,
    },
  };
}

test("4択の正解は統計に数えない（定着 Lv を上げない）", () => {
  const stats = POOL.map(() => ({ correct: 0, wrong: 0 }));
  const next = applySetToStats([graded({ poolIndex: 0, correct: true, byChoice: true })], stats, 1000);
  assert.deepEqual(next[0], { correct: 0, wrong: 0 });
});

test("4択で間違えたら記述式と同じく誤答として数える", () => {
  const stats = POOL.map(() => ({ correct: 3, wrong: 0 }));
  const next = applySetToStats([graded({ poolIndex: 0, correct: false, byChoice: true })], stats, 1000);
  assert.equal(next[0].wrong, 1);
});

test("記述式の正解はこれまでどおり数える", () => {
  const stats = POOL.map(() => ({ correct: 0, wrong: 0 }));
  const next = applySetToStats([graded({ poolIndex: 0, correct: true, byChoice: false })], stats, 1000);
  assert.equal(next[0].correct, 1);
});

test("4択の正解は定着の増減にも数えない", () => {
  const stats = POOL.map(() => ({ correct: 10, wrong: 0 }));
  // あと1回の正解で定着に届く語（記述式なら定着が1つ増える）
  stats[0] = { correct: 1, wrong: 0 };
  const { answers } = summarizeSet([graded({ poolIndex: 0, correct: true, byChoice: true })], stats);
  assert.equal(answers[0].choice, true);
  assert.equal(countRetentionGain(answers), 0);
});

test("答え方の保存値は壊れていれば記述式に戻す", () => {
  assert.equal(normalizeAnswerStyle("choice"), "choice");
  assert.equal(normalizeAnswerStyle("typing"), "typing");
  assert.equal(normalizeAnswerStyle(null), "typing");
  assert.equal(normalizeAnswerStyle("4択"), "typing");
});
