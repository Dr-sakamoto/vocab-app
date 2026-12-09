import assert from "node:assert/strict";
import test from "node:test";

import {
  CANARY_BREAK_MS,
  CANARY_PERIOD_MS,
  CANARY_SONG_MS,
  canaryState,
  formatCanaryRemaining,
  resumeCanary,
} from "../lib/canaryTimer.js";

test("25分たつまでは鳴かず、残り時間が減っていく", () => {
  const s = canaryState(0, 10 * 60_000);
  assert.equal(s.songs, 0);
  assert.equal(s.singing, false);
  assert.equal(s.remainingMs, 15 * 60_000);
});

test("25分で鳴き、次の25分を数え始める", () => {
  const s = canaryState(0, CANARY_PERIOD_MS);
  assert.equal(s.songs, 1);
  assert.equal(s.singing, true);
  assert.equal(s.remainingMs, CANARY_PERIOD_MS);

  const later = canaryState(0, CANARY_PERIOD_MS + CANARY_SONG_MS);
  assert.equal(later.songs, 1);
  assert.equal(later.singing, false);

  assert.equal(canaryState(0, CANARY_PERIOD_MS * 2 + 1000).songs, 2);
});

test("時計が巻き戻っても負にならない", () => {
  const s = canaryState(1000, 0);
  assert.equal(s.songs, 0);
  assert.equal(s.remainingMs, CANARY_PERIOD_MS);
});

test("休憩ぶん離れていたら数え直し、短ければ続きから", () => {
  assert.equal(resumeCanary(null, null, 500), 500);
  assert.equal(resumeCanary(100, null, 500), 100);
  assert.equal(resumeCanary(100, 1000, 1000 + CANARY_BREAK_MS - 1), 100);
  assert.equal(resumeCanary(100, 1000, 1000 + CANARY_BREAK_MS), 1000 + CANARY_BREAK_MS);
});

test("残り時間の表示", () => {
  assert.equal(formatCanaryRemaining(25 * 60_000), "あと25分");
  assert.equal(formatCanaryRemaining(11 * 60_000 + 1), "あと12分");
  assert.equal(formatCanaryRemaining(60_000), "あと1分");
  assert.equal(formatCanaryRemaining(42_000), "あと42秒");
  assert.equal(formatCanaryRemaining(-5), "あと0秒");
});
