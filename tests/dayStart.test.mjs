import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  DAY_START_STORAGE_KEY,
  DAY_START_VISIBLE_MS,
  dayStartSummary,
  shouldShowDayStart,
} from "../lib/dayStart.ts";

// 目標の表示は1日の最初に一度だけ見せて自動で消す。出題画面のヘッダーには常設しない。

const weekly = (over = {}) => ({
  daysThisWeek: 3,
  goal: 5,
  achievedThisWeek: false,
  weekStreak: 2,
  ...over,
});

test("日付が変わった最初の1回だけ出す", () => {
  assert.equal(shouldShowDayStart(null, "2026-12-12"), true);
  assert.equal(shouldShowDayStart(undefined, "2026-12-12"), true);
  assert.equal(shouldShowDayStart("2026-12-11", "2026-12-12"), true);
  assert.equal(shouldShowDayStart("2026-12-12", "2026-12-12"), false);
});

test("週の印は目標日数ぶんで、プレイした日数ぶんだけ点く", () => {
  const s = dayStartSummary(weekly(), 1, 3);
  assert.deepEqual(s.weekPips, [true, true, true, false, false]);
  assert.equal(s.weekDays, 3);
  assert.equal(s.weekGoal, 5);
  assert.equal(s.weekStreak, 2);
});

test("週の目標を超えて遊んだ日は、印は目標でとめて日数は実数のまま", () => {
  const s = dayStartSummary(weekly({ daysThisWeek: 7, achievedThisWeek: true }), 0, 3);
  assert.deepEqual(s.weekPips, [true, true, true, true, true]);
  assert.equal(s.weekDays, 7);
  assert.equal(s.weekAchieved, true);
});

test("今日の目標は解き終えたセット数と目標、届いたかを返す", () => {
  assert.deepEqual(
    { sets: dayStartSummary(weekly(), 2, 3).todaySets, reached: dayStartSummary(weekly(), 2, 3).todayReached },
    { sets: 2, reached: false },
  );
  assert.equal(dayStartSummary(weekly(), 3, 3).todayReached, true);
  assert.equal(dayStartSummary(weekly(), 5, 3).todaySets, 5);
});

test("不正な値でも壊れない（負の日数・0以下の目標）", () => {
  const s = dayStartSummary(weekly({ daysThisWeek: -2, goal: 0, weekStreak: -1 }), -1, 0);
  assert.deepEqual(s.weekPips, []);
  assert.equal(s.weekDays, 0);
  assert.equal(s.weekStreak, 0);
  assert.equal(s.todaySets, 0);
  assert.equal(s.dailyGoal, 1);
});

test("自動で消える長さと保存キーが決まっている", () => {
  assert.ok(DAY_START_VISIBLE_MS >= 3000 && DAY_START_VISIBLE_MS <= 6000);
  assert.equal(DAY_START_STORAGE_KEY, "vocab-day-start-shown");
});

test("バナーは押せるものを持たず、入力を邪魔しない", () => {
  const banner = readFileSync(
    new URL("../app/components/game/DayStartBanner.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(!/<button|onClick|<Link/.test(banner), "バナーに押せるものがある");
  assert.match(banner, /pointer-events-none/);
});

test("出題画面のヘッダーに目標の常設表示（日目標ドット・週目標・ゲージ）を置かない", () => {
  const studyScreen = readFileSync(
    new URL("../app/components/game/StudyScreen.tsx", import.meta.url),
    "utf8",
  );
  const header = studyScreen.slice(
    studyScreen.indexOf("<header"),
    studyScreen.indexOf("</header>"),
  );
  assert.ok(!header.includes("DailyGoalDots"), "日目標のドットが残っている");
  assert.ok(!header.includes("WeeklyGoalBadge"), "週目標のバッジが残っている");
  assert.ok(!header.includes("progressbar"), "ゲージが残っている");
  assert.match(studyScreen, /<DayStartBanner/);
});
