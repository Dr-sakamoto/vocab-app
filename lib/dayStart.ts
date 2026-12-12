// 1日の最初に出す目標のバナーのロジック。
// UI やストレージから切り離した純粋関数として実装し、テスト可能にしている。
//
// 出題画面のヘッダーには、目標の表示（日目標のドット・週目標・ゲージ）を常に置かない。
// 目標は1日の最初に一度だけ見せ、数秒で自動的に消す。押すものも待ちも無く、
// 出題が始まる前の表示なので出題中の割り込みにはならない。
//
// 主役は週の目標（lib/weeklyGoal.ts）。毎日の連続日数は1日休むと0に戻って
// 離脱を招くので、休んでも途切れない週単位で見せる。

import { WeeklyGoalStatus } from "./weeklyGoal";

/** その日にバナーを出し終えたことを覚えておく localStorage のキー（値は日付キー） */
export const DAY_START_STORAGE_KEY = "vocab-day-start-shown";

/** バナーを出しておく時間（ミリ秒）。自動で消える */
export const DAY_START_VISIBLE_MS = 4200;

/** 今日まだバナーを出していないか。日付キーが変わった最初の1回だけ出す。 */
export function shouldShowDayStart(
  lastShownKey: string | null | undefined,
  todayKey: string,
): boolean {
  return lastShownKey !== todayKey;
}

export interface DayStartSummary {
  /** 今週の目標日数ぶんの印。先頭から、プレイした日数ぶん（目標を超えない）だけ true */
  weekPips: boolean[];
  /** 今週プレイした日数（目標を超えても実数） */
  weekDays: number;
  weekGoal: number;
  weekAchieved: boolean;
  /** 目標を達成した週が続いている週数 */
  weekStreak: number;
  /** 今日解き終えたセット数（目標を超えても実数）と、1日の目標セット数 */
  todaySets: number;
  dailyGoal: number;
  todayReached: boolean;
}

/** バナーに載せる中身。週の目標と、今日の目標への進みだけ。 */
export function dayStartSummary(
  weekly: WeeklyGoalStatus,
  todaySets: number,
  dailyGoal: number,
): DayStartSummary {
  const goal = Math.max(0, Math.floor(weekly.goal));
  const days = Math.max(0, Math.floor(weekly.daysThisWeek));
  const filled = Math.min(days, goal);
  return {
    weekPips: Array.from({ length: goal }, (_, i) => i < filled),
    weekDays: days,
    weekGoal: goal,
    weekAchieved: weekly.achievedThisWeek,
    weekStreak: Math.max(0, Math.floor(weekly.weekStreak)),
    todaySets: Math.max(0, Math.floor(todaySets)),
    dailyGoal: Math.max(1, Math.floor(dailyGoal)),
    todayReached: todaySets >= dailyGoal,
  };
}
