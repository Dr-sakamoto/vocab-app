import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildGlossPrompt,
  MAX_GLOSS_LENGTH,
  MAX_LINES,
  parseGlossRequest,
  parseGlossResponse,
} from "../lib/contextGloss.ts";

const lines = [
  { text: "he rebelled against both", words: ["rebelled against"] },
  { text: "a radical critique of morality", words: ["radical", "critique", "morality"] },
];

test("リクエストの検証：形・件数・長さ", () => {
  assert.deepEqual(parseGlossRequest({ lines }), lines);
  assert.equal(parseGlossRequest({ lines: [] }), null);
  assert.equal(parseGlossRequest({}), null);
  assert.equal(parseGlossRequest({ lines: [{ text: "x", words: [] }] }), null);
  assert.equal(parseGlossRequest({ lines: [{ text: "x".repeat(301), words: ["x"] }] }), null);
  assert.equal(parseGlossRequest({ lines: [{ text: "x", words: [1] }] }), null);
  assert.equal(
    parseGlossRequest({ lines: Array.from({ length: MAX_LINES + 1 }, () => lines[0]) }),
    null,
  );
});

test("プロンプトに字幕と語が入る", () => {
  const prompt = buildGlossPrompt(lines);
  assert.match(prompt, /rebelled against/);
  assert.match(prompt, /"id":1/);
});

test("応答を入力と同じ形にそろえる（足りない・壊れた所は空文字）", () => {
  const raw = JSON.stringify({ glosses: [["に反抗する"], ["急進的な", 3]] });
  assert.deepEqual(parseGlossResponse(raw, lines), [["に反抗する"], ["急進的な", "", ""]]);
});

test("括弧書きは外し、長すぎる訳は切る", () => {
  const raw = JSON.stringify({ glosses: [["（人に）反抗する"], ["あ".repeat(20), "批評", "道徳"]] });
  const out = parseGlossResponse(raw, lines);
  assert.equal(out[0][0], "反抗する");
  assert.equal(out[1][0].length, MAX_GLOSS_LENGTH);
});

test("前後に文が付いた JSON も読む。読めなければ null", () => {
  assert.deepEqual(
    parseGlossResponse('結果: {"glosses": [["反抗する"], ["a","b","c"]]}', lines),
    [["反抗する"], ["a", "b", "c"]],
  );
  assert.equal(parseGlossResponse("no json", lines), null);
  assert.equal(parseGlossResponse(42, lines), null);
});

test("訳は字幕に出た形のまま（過去分詞などの意味も含める）と指示する", () => {
  const prompt = buildGlossPrompt(lines);
  assert.match(prompt, /字幕に出た形そのものを訳す/);
  assert.match(prompt, /rebelled → 反抗した/);
  assert.doesNotMatch(prompt, /辞書の見出しの形にする/);
});

test("固有名詞は小文字の字幕でも文脈で見分けて空文字にするよう指示する", () => {
  const prompt = buildGlossPrompt(lines);
  assert.match(prompt, /人名・地名・団体名・作品名などの固有名詞は空文字/);
  assert.match(prompt, /小文字だけのこともある/);
});
