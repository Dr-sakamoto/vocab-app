"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import storage from "@/lib/storage";
import { toDateKey } from "@/lib/streak";
import { WeeklyGoalStatus } from "@/lib/weeklyGoal";
import {
  DAY_START_STORAGE_KEY,
  DAY_START_VISIBLE_MS,
  dayStartSummary,
  shouldShowDayStart,
} from "@/lib/dayStart";

export interface DayStartBannerProps {
  /** 保存した記録を読み終えたか。読む前に出すと「今週 0 / 5 日」の古い値が出てしまう */
  ready: boolean;
  /** 1問でも確定したら、出題が始まっているのでたたむ */
  answered: number;
  weekly: WeeklyGoalStatus;
  todaySets: number;
  dailyGoal: number;
}

/**
 * 1日の最初に一度だけ出す目標のバナー。今週の目標日数と、今日の目標セット数への進み。
 *
 * 出題画面のヘッダーには目標を常設しない（毎日同じ数字が視界に居座る必要は無い）。
 * ここで見せて、数秒で自動的に消える。押すものも待ちも無く、石板より上の空の帯に出すので
 * 最初の問題にも回答欄にも重ならない（pointer-events-none で入力も通す）。
 * 1問目を確定したら、時間を待たずにたたむ。
 *
 * 主役は週の目標。毎日の連続日数は1日休むと0に戻って離脱を招くので、
 * 休んでも途切れない週単位で見せる（lib/weeklyGoal.ts）。
 */
export default function DayStartBanner({
  ready,
  answered,
  weekly,
  todaySets,
  dailyGoal,
}: DayStartBannerProps) {
  const [visible, setVisible] = useState(false);

  // 読み込みが済んだ最初の1回だけ、今日まだ出していなければ出す。
  // 出したことは日付で覚える（同じ日に画面へ戻ってきても出し直さない）。
  // 判定と保存はタイマーの中で行う（開発時の二重実行でも1回しか出ない）。
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      const today = toDateKey(new Date());
      if (!shouldShowDayStart(storage.getString(DAY_START_STORAGE_KEY, ""), today)) return;
      storage.setString(DAY_START_STORAGE_KEY, today);
      setVisible(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => setVisible(false), DAY_START_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [visible]);

  const show = visible && answered === 0;
  const s = dayStartSummary(weekly, todaySets, dailyGoal);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="day-start"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10, transition: { duration: 0.25 } }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute inset-x-3 top-3 z-30 rounded-md border-2 border-line-strong bg-surface-1 px-3 py-2 text-ink-2 shadow-sm"
          role="status"
          aria-label={`今週 ${s.weekDays} 日、目標 ${s.weekGoal} 日。${
            s.weekStreak > 0 ? `${s.weekStreak} 週連続。` : ""
          }今日の目標 ${s.dailyGoal} セット中 ${Math.min(s.todaySets, s.dailyGoal)} セット`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2" aria-hidden>
              <span className="text-xs text-ink-3">今週</span>
              <span className="flex items-center gap-1">
                {s.weekPips.map((on, i) => (
                  <span
                    key={i}
                    className={`h-2.5 w-2.5 rounded-full border border-line-strong ${
                      on ? (s.weekAchieved ? "bg-positive" : "bg-accent") : "bg-surface-2"
                    }`}
                  />
                ))}
              </span>
              <span className="tabular-nums text-sm text-ink-1">
                {s.weekDays} / {s.weekGoal} 日
              </span>
            </div>
            {s.weekStreak > 0 && (
              <span className="whitespace-nowrap text-xs tabular-nums text-ink-1" aria-hidden>
                {s.weekStreak} 週連続
              </span>
            )}
          </div>
          <div className="mt-1 text-xs text-ink-3" aria-hidden>
            今日の目標{" "}
            <span className="tabular-nums text-ink-1">
              {Math.min(s.todaySets, s.dailyGoal)} / {s.dailyGoal}
            </span>{" "}
            セット
            {s.todayReached && <span className="ml-1 text-positive">達成</span>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
