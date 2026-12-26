import assert from "node:assert/strict";
import test from "node:test";

import {
  MURMUR_IDLE_MS,
  MURMUR_LINES,
  MURMUR_MAX_MS,
  MURMUR_MIN_MS,
  normalizeMurmur,
  pickMurmur,
  sayMurmur,
  tickMurmur,
} from "../lib/minerMurmur.js";
import { FACILITIES } from "../lib/mineEconomy.js";

const DAY = 24 * 60 * 60_000;
const NOW = 1_000 * DAY;
const context = (over = {}) => ({
  now: NOW,
  retained: 50,
  pickaxe: 0,
  facilities: [],
  hasDrill: false,
  missing: false,
  comeback: null,
  ...over,
});
const due = (over = {}) => ({ ...normalizeMurmur(null), playedMs: MURMUR_MAX_MS, ...over });

test("独り言：遊んだ時間が8分に届くまでは出さず、12分たてば必ず出す", () => {
  assert.equal(pickMurmur(due({ playedMs: MURMUR_MIN_MS - 1 }), context(), () => 0), null);
  assert.ok(pickMurmur(due(), context(), () => 0.999));
});

test("独り言：席を外していた時間は数えない", () => {
  let state = tickMurmur(normalizeMurmur(null), NOW);
  state = tickMurmur(state, NOW + 60_000);
  assert.equal(state.playedMs, 60_000);
  state = tickMurmur(state, NOW + 60_000 + MURMUR_IDLE_MS);
  assert.equal(state.playedMs, 60_000);
});

test("独り言：石の話は、前振り → すぐ次に名前 → 3日後に砕ける、の順で一度きり", () => {
  assert.ok(![0, 0.3, 0.6, 0.99].some((r) => /『石』/.test(pickMurmur(due(), context(), () => r).text)));
  const found = sayMurmur(due(), { id: "stone-found" }, NOW);
  assert.equal(pickMurmur(found, context()), null, "続けざまには言わない");
  const named = pickMurmur({ ...found, playedMs: MURMUR_MAX_MS }, context({ missing: true }));
  assert.equal(named.id, "stone-named");
  assert.equal(pickMurmur(found, context({ now: NOW + DAY })).id, "stone-named", "翌日は始めてすぐ言う");
  const after = { ...sayMurmur(found, named, NOW), playedMs: MURMUR_MAX_MS };
  for (const r of [0, 0.5, 0.99]) {
    assert.notEqual(pickMurmur(after, context({ now: NOW + 2 * DAY }), () => r).id, "stone-broken");
  }
  const broken = pickMurmur(after, context({ now: NOW + 3 * DAY }));
  assert.equal(broken.id, "stone-broken");
  const end = { ...sayMurmur(after, broken, NOW + 3 * DAY), playedMs: MURMUR_MAX_MS };
  for (let r = 0; r < 1; r += 0.02) {
    assert.doesNotMatch(pickMurmur(end, context({ now: NOW + 99 * DAY }), () => r).id, /^stone/);
  }
});

test("独り言：一通り聞くまで同じものは出ず、聞き終わっても途切れない", () => {
  let state = due();
  const heard = [];
  for (let i = 0; i < 120; i += 1) {
    const now = NOW + i * DAY;
    const murmur = pickMurmur(state, context({ now, pickaxe: 1, facilities: ["survey"], hasDrill: true }));
    heard.push(murmur.id);
    state = { ...sayMurmur(state, murmur, now), playedMs: MURMUR_MAX_MS };
  }
  const lines = MURMUR_LINES.map((line) => line.id);
  assert.deepEqual(lines.filter((id) => !heard.includes(id)), []);
  for (const line of MURMUR_LINES.filter((l) => l.once)) {
    assert.equal(heard.filter((id) => id === line.id).length, 1, line.id);
  }
});

test("独り言：建てていない施設・持っていないドリルの話はしない", () => {
  assert.ok(FACILITIES.some((f) => f.id === "survey"));
  for (let r = 0; r < 1; r += 0.02) {
    const { id } = pickMurmur(due(), context(), () => r);
    assert.ok(!["survey", "drill", "new-pick", "frog-gone", "egg-still"].includes(id), id);
  }
});

test("独り言：本人の記録に触れる", () => {
  const word = pickMurmur(due(), context({ comeback: { word: "severe", wrong: 3 } }));
  assert.equal(word.text, "「severe」か。三回も外したのに、今日は割るんだもんな。");
  const count = pickMurmur(due(), context({ retained: 304 }));
  assert.match(count.text, /^300語。/);
  assert.notEqual(pickMurmur(due({ countSaid: 300 }), context({ retained: 304 })).id, "count");
  assert.notEqual(pickMurmur(due(), context({ retained: 380 })).id, "count", "過ぎた節目は言わない");
  assert.equal(pickMurmur(due(), context({ missing: true })).id, "missing");
  const back = tickMurmur({ ...normalizeMurmur(null), lastPlayedAt: NOW - 30 * DAY }, NOW);
  assert.equal(pickMurmur(back, context()).id, "returned", "一か月ぶりなら待たずに言う");
});

test("独り言：石板に収まる長さで、壊れた保存値でも動く", () => {
  assert.equal(new Set(MURMUR_LINES.map((l) => l.text)).size, MURMUR_LINES.length);
  for (const { text } of MURMUR_LINES) assert.ok(text.length <= 45, text);
  assert.deepEqual(normalizeMurmur({ said: { a: "x" }, playedMs: -1 }), normalizeMurmur(null));
});
