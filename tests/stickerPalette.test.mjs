import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

// 上のバーのステッカーは貼り紙なので、ライト/ダークで色を変えない。
// 文字が読める明るさ差を数値で固定する（WCAG SC 1.4.3：本文 4.5:1）。

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

function token(name) {
  const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6});`).exec(css);
  assert.ok(m, `--${name} が globals.css に無い`);
  return m[1];
}

function luminance(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    .map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    })
    .reduce((acc, c, i) => acc + c * [0.2126, 0.7152, 0.0722][i], 0);
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("ステッカーの文字は、紙・黄色・黒の台の上で 4.5:1 以上", () => {
  const ink = token("sticker-ink");
  const paper = token("sticker-paper");
  const yellow = token("sticker-yellow");
  const yellowInk = token("sticker-yellow-ink");
  assert.ok(contrast(ink, paper) >= 4.5, "紙の上の黒");
  assert.ok(contrast(ink, yellow) >= 4.5, "黄色の上の黒");
  assert.ok(contrast(yellowInk, yellow) >= 4.5, "黄色の上の選ばれていない文字");
  assert.ok(contrast(paper, ink) >= 4.5, "選ばれた側（黒の台の上の白）");
});

test("ステッカーの色はダークで上書きしない（貼り紙は明暗で変えない）", () => {
  const darkAt = css.indexOf("@media (prefers-color-scheme: dark)");
  const darkEnd = css.indexOf("@theme inline");
  assert.ok(!css.slice(darkAt, darkEnd).includes("--sticker-"), "ダークで --sticker-* を上書きしている");
});

test("角丸は --sticker-radius の1か所で決める（0 にすれば四角いドット絵にそろう）", () => {
  assert.match(css, /--sticker-radius:\s*\d+px;/);
  const sticker = css.slice(css.indexOf(".sticker {"), css.indexOf(".sticker-btn {"));
  assert.match(sticker, /border-radius:\s*var\(--sticker-radius\)/);
});

test("上のバーの札・ボタン・切替はステッカーのクラスを使い、押せる札は 36px 以上", () => {
  const studyScreen = readFileSync(
    new URL("../app/components/game/StudyScreen.tsx", import.meta.url),
    "utf8",
  );
  const header = studyScreen.slice(studyScreen.indexOf("<header"), studyScreen.indexOf("</header>"));
  assert.ok(header.includes("sticker sticker-btn"), "操作ボタンがステッカーではない");
  assert.ok(header.includes('className="sticker tabular-nums'), "回答数の札がステッカーではない");
  assert.ok(studyScreen.includes("sticker-seg"), "答え方の切替がステッカーではない");
  assert.ok(header.includes("h-9 w-9"), "操作ボタンが 36px 未満");
});
