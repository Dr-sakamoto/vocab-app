import { WordStat } from "./types";

/*
 * フラッシュ機能は廃止した。ここに残すのは次の2つだけ：
 * - hasRecoveredFromMistakes：定着の判定（lib/retention.ts）が使う
 * - 旧フラッシュの進行位置の型と合流：クラウドの user_meta.flash_progress を
 *   読み書きする同期（lib/sync.ts）が壊れないよう、保存形式だけ残している
 */

/**
 * 苦手語の「卒業」ライン。誤答1回につきこの回数だけ正解を積み上げていれば、
 * 累計の誤答回数がいくつであってももう苦手語とはみなさない。
 */
const RECOVERY_CORRECT_PER_WRONG = 2;

/**
 * 誤答したあとに正解を積み直して定着したか。
 *
 * 統計は累計の correct/wrong しか持たない（誤答の「あと」に何があったかは
 * 記録していない）ため、正解と誤答の比で近似する。これを見ないと苦手判定が
 * 累計誤答回数だけになり、「5回落としたがその後は毎回正解している語」と
 * 「その後も落とし続けている語」が同じ扱いのまま苦手扱いのまま残り続ける。
 *
 * 累計しか持たない以上「昔たくさん正解したが最近落とし始めた語」は
 * 卒業と判定されうるが、その語は通常の出題側（getQuestionWeight）が
 * weakness で拾うため、ここでは比のシンプルさを取る。
 */
export function hasRecoveredFromMistakes(stat: WordStat | undefined): boolean {
  const correct = stat?.correct ?? 0;
  const wrong = stat?.wrong ?? 0;
  if (wrong === 0) return true;
  return correct >= wrong * RECOVERY_CORRECT_PER_WRONG;
}

/** localStorage に保存する形（Set は配列にする）。どちらのモードで保存したかも持つ */
export interface StoredFlashProgress {
  index: number;
  seen: number[];
  lap: number;
  mistakeOnly: boolean;
}

/** クラウドから戻ってきた値を StoredFlashProgress として安全に読む */
export function normalizeStoredFlashProgress(raw: unknown): StoredFlashProgress | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const stored = raw as Partial<StoredFlashProgress>;
  if (!Number.isInteger(stored.index) || (stored.index as number) < 0) return null;
  const seen = Array.isArray(stored.seen)
    ? stored.seen.filter((i): i is number => Number.isInteger(i) && i >= 0)
    : [];
  const lap = Number.isFinite(stored.lap) ? Math.max(1, Math.floor(stored.lap as number)) : 1;
  return {
    index: stored.index as number,
    seen,
    lap,
    mistakeOnly: stored.mistakeOnly === true,
  };
}

/**
 * 端末をまたいだフラッシュの進行位置を合流させる。
 *
 * 「周回数 → その周で見た語数」の順に進んでいる方を採る。同点はローカルを残す。
 */
export function mergeStoredFlashProgress(
  local: unknown,
  remote: unknown,
): StoredFlashProgress | null {
  const here = normalizeStoredFlashProgress(local);
  const there = normalizeStoredFlashProgress(remote);
  if (!here) return there;
  if (!there) return here;
  if (there.lap !== here.lap) return there.lap > here.lap ? there : here;
  return there.seen.length > here.seen.length ? there : here;
}
