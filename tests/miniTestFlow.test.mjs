import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

// 小テストモード（lib/miniTest.ts）を出題の列へ組み込んだときの約束を固定する。
// 状態遷移そのものは tests/miniTest.test.mjs のほう。

const root = new URL("../", import.meta.url);
const readSrc = (p) => readFileSync(new URL(p, root), "utf8");
const context = readSrc("app/contexts/QuizGameContext.tsx");
const sheet = readSrc("app/components/game/QuizSheet.tsx");
const quizSetHook = readSrc("app/hooks/useQuizSet.ts");

test("区切りの札は答える欄を持たない石板として描く（回答欄も採掘の当たりも出さない）", () => {
  const branch = sheet.slice(sheet.indexOf("if (entry.flavor) {"), sheet.indexOf("const hit"));
  assert.ok(branch.includes("<FlavorPlaque"), "札を描いていない");
  assert.ok(!branch.includes("TypingAnswerRow"), "札に回答欄が付いている");
  assert.ok(!branch.includes("SlotFind"), "札に採掘の当たりが付いている");
});

test("区切りの札は最初から確定済み・採点なしで置き、回答数に数えない", () => {
  assert.match(quizSetHook, /committed: true,\s*outcome: null,\s*flavor,/);
  assert.match(quizSetHook, /e\.committed && isQuestionEntry\(e\)/);
});

test("小テストの間は、メインの継ぎ足し（10問の抽選）を止める", () => {
  const fn = context.slice(context.indexOf("const appendNextSet = useCallback"));
  assert.ok(
    fn.slice(0, 300).includes('studyModeRef.current === "mini"'),
    "小テスト中もメインの10問を継ぎ足してしまう",
  );
});

test("ループで出し直した設問では「定着！」を出さない（統計に数えないので定着も進めない）", () => {
  assert.match(context, /const counts = entry\.retry !== true;/);
  assert.match(context, /const retained = counts && isRetentionMoment/);
});

test("出題の流れを切り替えても、いま見えている窓の中は消さない", () => {
  const fn = context.slice(context.indexOf("const handleStudyModeChange"));
  assert.ok(fn.includes("const cut = windowStart + QUIZ_WINDOW_SIZE;"));
  assert.ok(fn.includes("trimChunkBounds(chunkBoundsRef.current, cut)"));
});
