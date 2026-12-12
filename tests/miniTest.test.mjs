import assert from "node:assert/strict";
import test from "node:test";

import {
  CHECK_FROM_LAST_SET,
  CHECK_SIZE,
  MAX_MISSES,
  MINI_SET_SIZE,
  advanceRound,
  dropUnknownWords,
  isRoundClear,
  isWeakWord,
  missedWords,
  nextBatch,
  normalizeMiniTestState,
  pickCheckWords,
  recordAnswer,
  startFlavor,
  startLearnSet,
} from "../lib/miniTest.js";

const ids = (n, prefix = "w") => Array.from({ length: n }, (_, i) => `${prefix}${i}`);

test("小テスト：新しい語を10語ずつのセットにする", () => {
  const state = startLearnSet(null, ids(25));
  assert.equal(state.stage, "learn");
  assert.equal(state.setNumber, 1);
  assert.equal(state.words.length, MINI_SET_SIZE);
  assert.deepEqual(state.remaining, state.words);
});

test("小テスト：新しい語が無ければ始めない", () => {
  assert.equal(startLearnSet(null, []), null);
});

test("小テスト：正解した語は抜け、外した語は後ろへ回ってもう一度出る", () => {
  let state = startLearnSet(null, ["a", "b", "c"]);
  state = recordAnswer(state, "a", true);
  state = recordAnswer(state, "b", false);
  assert.deepEqual(state.remaining, ["c", "b"]);
  assert.deepEqual(missedWords(state), ["b"]);
  state = recordAnswer(state, "c", true);
  state = recordAnswer(state, "b", true);
  assert.equal(isRoundClear(state), true);
});

test("小テスト：同じ語を MAX_MISSES 回外したら、その回は免除する（詰み防止）", () => {
  let state = startLearnSet(null, ["a", "b"]);
  for (let k = 0; k < MAX_MISSES - 1; k += 1) state = recordAnswer(state, "a", false);
  assert.ok(state.remaining.includes("a"));
  state = recordAnswer(state, "a", false);
  assert.deepEqual(state.remaining, ["b"]);
  assert.equal(state.misses.a, MAX_MISSES);
});

test("小テスト：このループの語でない回答は無視する", () => {
  const state = startLearnSet(null, ["a"]);
  assert.equal(recordAnswer(state, "zzz", false), state);
  const cleared = recordAnswer(state, "a", true);
  assert.equal(recordAnswer(cleared, "a", false), cleared);
});

test("小テスト：答えを待っている語は継ぎ足さない", () => {
  const state = startLearnSet(null, ["a", "b", "c"]);
  assert.deepEqual(nextBatch(state, new Set(["a", "c"])), ["b"]);
  assert.deepEqual(nextBatch(state, new Set()), ["a", "b", "c"]);
});

test("小テスト：セットを抜けたら確認テストへ、合格したら次のセットへ", () => {
  let state = startLearnSet(null, ids(10));
  state = recordAnswer(state, "w3", false);
  for (const id of ids(10)) state = recordAnswer(state, id, true);
  assert.equal(isRoundClear(state), true);

  const toCheck = advanceRound(state, {
    fresh: ids(10, "n"),
    check: ["w3", "old1"],
    checkEnabled: true,
  });
  assert.equal(toCheck.state.stage, "check");
  assert.deepEqual(toCheck.state.remaining, ["w3", "old1"]);
  assert.deepEqual(toCheck.state.lastSetMissed, ["w3"]);
  assert.deepEqual(toCheck.state.lastSetWords, ids(10));
  assert.match(toCheck.flavor.title, /第1セット クリア/);
  assert.match(toCheck.flavor.note, /確認テスト/);

  let check = toCheck.state;
  check = recordAnswer(check, "w3", true);
  check = recordAnswer(check, "old1", true);
  const toLearn = advanceRound(check, { fresh: ids(10, "n"), check: [], checkEnabled: true });
  assert.equal(toLearn.state.stage, "learn");
  assert.equal(toLearn.state.setNumber, 2);
  assert.deepEqual(toLearn.state.words, ids(10, "n"));
  assert.match(toLearn.flavor.title, /合格/);
  assert.ok(toLearn.state.round > check.round);
});

test("小テスト：確認テストを挟まないときはセットが続く", () => {
  let state = startLearnSet(null, ["a"]);
  state = recordAnswer(state, "a", true);
  const next = advanceRound(state, { fresh: ["b"], check: ["x"], checkEnabled: false });
  assert.equal(next.state.stage, "learn");
  assert.equal(next.state.setNumber, 2);
  assert.deepEqual(next.state.words, ["b"]);
});

test("小テスト：新しい語を出し切ったら終わる", () => {
  let state = startLearnSet(null, ["a"]);
  state = recordAnswer(state, "a", true);
  const next = advanceRound(state, { fresh: [], check: [], checkEnabled: true });
  assert.equal(next.state, null);
  assert.match(next.flavor.note, /残っていない/);
});

test("小テスト：始まりの札はセットか確認テストかで変わる", () => {
  const learn = startLearnSet(null, ["a", "b"]);
  assert.match(startFlavor(learn).title, /第1セット/);
  const check = advanceRound(recordAnswer(recordAnswer(learn, "a", true), "b", true), {
    fresh: [],
    check: ["x"],
    checkEnabled: true,
  }).state;
  assert.match(startFlavor(check).title, /確認テスト/);
});

const stat = (correct, wrong, correctStreak = 0) => ({ correct, wrong, correctStreak });

test("確認テスト：苦手語は定着の低い語・取り返せ・取り返しきれていない語", () => {
  assert.equal(isWeakWord({ id: "a", stat: undefined, revenge: false }), false);
  assert.equal(isWeakWord({ id: "a", stat: stat(0, 2), revenge: false }), true);
  assert.equal(isWeakWord({ id: "a", stat: stat(10, 0, 5), revenge: false }), false);
  assert.equal(isWeakWord({ id: "a", stat: stat(10, 0, 5), revenge: true }), true);
});

test("確認テスト：直前のセットで外した語を先に入れ、残りを苦手の強い順に選ぶ", () => {
  const candidates = [
    { id: "strong", stat: stat(10, 0, 5), revenge: false },
    { id: "weak1", stat: stat(0, 3), revenge: false },
    { id: "weak2", stat: stat(1, 1), revenge: false },
    { id: "weak3", stat: stat(0, 1), revenge: true },
    { id: "weak4", stat: stat(0, 5), revenge: true },
    { id: "set1", stat: stat(0, 1), revenge: false },
  ];
  const picked = pickCheckWords({
    candidates,
    lastSetMissed: ["set1", "set2", "set3"],
    lastSetWords: ["set1", "set2", "set3", "set4"],
    random: () => 0,
  });
  assert.equal(picked.length, CHECK_SIZE);
  // 直前のセットで外した語は必ず入り、間を空けるため後ろへ回る
  assert.deepEqual(picked.slice(-CHECK_FROM_LAST_SET), ["set1", "set2"]);
  assert.ok(!picked.includes("strong"));
  assert.equal(picked[0], "weak4");
  assert.equal(new Set(picked).size, picked.length);
});

test("確認テスト：苦手語が足りなければ直前のセットの語で埋める", () => {
  const picked = pickCheckWords({
    candidates: [{ id: "strong", stat: stat(10, 0, 5), revenge: false }],
    lastSetMissed: [],
    lastSetWords: ["a", "b", "c", "d", "e", "f"],
    random: () => 0.5,
  });
  assert.equal(picked.length, CHECK_SIZE);
  assert.ok(picked.every((id) => ["a", "b", "c", "d", "e", "f"].includes(id)));
});

test("確認テスト：語がまったく無ければ空", () => {
  assert.deepEqual(
    pickCheckWords({ candidates: [], lastSetMissed: [], lastSetWords: [] }),
    [],
  );
});

test("保存した状態：崩れた値は捨て、正しい値は読み直せる", () => {
  assert.equal(normalizeMiniTestState(null), null);
  assert.equal(normalizeMiniTestState({ stage: "learn", words: [] }), null);
  assert.equal(normalizeMiniTestState({ stage: "nope", words: ["a"] }), null);
  const state = recordAnswer(startLearnSet(null, ["a", "b"]), "a", false);
  assert.deepEqual(normalizeMiniTestState(JSON.parse(JSON.stringify(state))), state);
  const repaired = normalizeMiniTestState({
    stage: "check",
    words: ["a", 3],
    remaining: ["a", "zzz"],
    misses: { a: 2, b: "x" },
  });
  assert.deepEqual(repaired.words, ["a"]);
  assert.deepEqual(repaired.remaining, ["a"]);
  assert.deepEqual(repaired.misses, { a: 2 });
  assert.equal(repaired.round, 1);
});

test("保存した状態：収録語から消えた語は落とす", () => {
  const state = startLearnSet(null, ["a", "gone", "b"]);
  const kept = dropUnknownWords(state, (id) => id !== "gone");
  assert.deepEqual(kept.words, ["a", "b"]);
  assert.deepEqual(kept.remaining, ["a", "b"]);
});
