import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

// 結果発表を出さなくなっても、覚えた量と解放の位置が出題中に見えるようにする。
// 札は石板の列の上の帯（坑道の札と同じ列）に置き、回答中も隠さない。構造として固定しておく。

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const studyScreen = read("../app/components/game/StudyScreen.tsx");
const badge = read("../app/components/game/LearningBadge.tsx");

test("出題中の坑道の帯に学習の札を渡している", () => {
  assert.match(studyScreen, /<MineColumn[\s\S]*hudEnd=\{\s*<LearningBadge/);
  assert.match(studyScreen, /retained=\{result\.retention\.retained\}/);
  assert.match(studyScreen, /levelCounts=\{result\.retention\.levelCounts\}/);
});

test("学習の札は回答中に隠す chromeClass の下に置かない", () => {
  const header = studyScreen.slice(
    studyScreen.indexOf("<header"),
    studyScreen.indexOf("</header>"),
  );
  assert.ok(!header.includes("LearningBadge"), "札がヘッダー（回答中に隠れる側）に入っている");
});

test("札は定着ドーナツ・定着語数・解放の段階と次の解放までを見せ、押すものを持たない", () => {
  assert.match(badge, /<RetentionRing[^>]*compact/);
  assert.match(badge, /定着/);
  assert.match(badge, /tier\.label/);
  assert.match(badge, /unlockProgress\(gate\)/);
  assert.ok(!/<button|onClick|<Link/.test(badge), "札に押せるものがある");
});
