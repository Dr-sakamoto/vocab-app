import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// 書体の方針を数値・構造として固定するテスト。
//
// 方針
//   1. 字はすべてドット書体。英数字は自作の VocabMine Pixel（--font-pixel、
//      scripts/gen-pixel-font.py で生成）、日本語は DotGothic16（--font-dot）。
//      自作書体は ASCII だけを持ち、それ以外は 1 字ずつ DotGothic16 へ回る。
//   2. ドットの字面の組（自作＋DotGothic16）の間に、ほかの欧文書体を挟まない。
//      system-ui などが入ると、同じ一行の中でラテン文字だけ OS の UI 書体に
//      なり「0 / 10 正解」のような混在行で字面がそろわない。
//   3. ウェイトは1つだけ。強弱は太さではなく文字色とサイズで付ける。

const root = new URL("../", import.meta.url);
const readSrc = (p) => readFileSync(new URL(p, root), "utf8");

const css = readSrc("app/globals.css");
const layout = readSrc("app/layout.tsx");

/** app/ 配下の .tsx を全部集める */
function collectTsx(dir = "app") {
  const out = [];
  for (const entry of readdirSync(new URL(dir + "/", root), { withFileTypes: true })) {
    if (entry.isDirectory()) out.push(...collectTsx(join(dir, entry.name)));
    else if (entry.name.endsWith(".tsx")) out.push(join(dir, entry.name));
  }
  return out;
}

const tsxFiles = collectTsx();

test("body のフォントスタックは自作のドット書体 → 和文のドット書体の順で始まる", () => {
  const body = css.slice(css.indexOf("\nbody {"));
  const stack = body.slice(body.indexOf("font-family:"), body.indexOf(";", body.indexOf("font-family:")));

  const pixel = stack.indexOf("var(--font-pixel)");
  const dot = stack.indexOf("var(--font-dot)");
  assert.ok(pixel >= 0, "自作のドット書体（--font-pixel）がスタックに無い");
  assert.ok(dot > pixel, "和文のドット書体（--font-dot）が自作書体のすぐ後に来ていない");
  // 欧文専用書体が混ざると、英数字の一部だけ別書体になり字面がそろわない
  for (const latinOnly of ["system-ui", "Arial", "Helvetica", "-apple-system", "Segoe UI", "Roboto"]) {
    assert.ok(
      !stack.includes(latinOnly),
      `欧文専用の ${latinOnly} がスタックに入っている（ドット書体と別の字面になる）`,
    );
  }
});

test("UIの基準ウェイトが body に明示され、太字の合成を止めている", () => {
  const body = css.slice(css.indexOf("\nbody {"));
  const decl = body.slice(0, body.indexOf("}"));
  assert.match(decl, /font-weight:\s*400/, "body に font-weight: 400 がない");
  // ドット書体を合成ボールドで太らせると、ドットがにじんで潰れる
  assert.match(decl, /font-synthesis-weight:\s*none/, "body で太字の合成を止めていない");
});

test("読み込む書体のウェイトは1つだけ（太字を使わない）", () => {
  const dot = /DotGothic16\(\{[^}]*weight:\s*"([^"]*)"/s.exec(layout);
  assert.ok(dot, "layout.tsx で DotGothic16 の weight 指定が見つからない");
  assert.equal(dot[1], "400");
  const pixel = /localFont\(\{[^}]*weight:\s*"([^"]*)"/s.exec(layout);
  assert.ok(pixel, "layout.tsx で自作書体（localFont）の weight 指定が見つからない");
  assert.equal(pixel[1], "400");
});

test("自作のドット書体のファイルがあり、layout から読み込んでいる", () => {
  const m = /localFont\(\{[^}]*src:\s*"([^"]+)"/s.exec(layout);
  assert.ok(m, "layout.tsx で localFont の src が見つからない");
  const font = readFileSync(new URL(m[1], new URL("app/", root)));
  // woff2 の先頭 4 バイトは "wOF2"
  assert.equal(font.subarray(0, 4).toString("latin1"), "wOF2", `${m[1]} が woff2 ではない`);
});

test("コンポーネントに太さ指定のユーティリティが残っていない", () => {
  // 読み込んでいないウェイトを指定すると合成ボールドで字形が崩れる。
  // 階層は文字色（--ink-1/2/3）とサイズで付ける方針。
  for (const file of tsxFiles) {
    const hits = [...readSrc(file).matchAll(/\bfont-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black)\b/g)]
      .map((x) => x[0]);
    assert.deepEqual(hits, [], `${file} に太さ指定が残っている`);
  }
});

test("出題語の書体指定（--font-word）は出題語だけに使う", () => {
  // CSS変数名（--font-word）ではなく Tailwind のユーティリティ指定だけを拾う
  const users = tsxFiles.filter((f) => /(?<!-)\bfont-word\b/.test(readSrc(f)));
  assert.deepEqual(
    users.sort(),
    ["app/components/flash/FlashScreen.tsx", "app/components/game/QuestionCard.tsx"].sort(),
    "出題カード以外で出題語の書体指定が使われている",
  );
});

test("外部フォントCDNを直接読み込まない（next/font 経由で自己ホストする）", () => {
  for (const file of tsxFiles) {
    const src = readSrc(file);
    assert.ok(
      !src.includes("fonts.googleapis.com") && !src.includes("fonts.gstatic.com"),
      `${file} が外部フォントCDNを直接参照している`,
    );
  }
});
