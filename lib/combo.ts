/**
 * 連続正解（コンボ）。採掘レイヤーの演出の1つで、出題も採点も変えない。
 *
 * 毎問の手応えを足す。正解が続くほど坑道の断面の「N連」の札が育ち、
 * ツルハシの「カツン」が高くなる。節目（5・10・20連…）では札を大きく跳ねさせ、
 * 短いファンファーレを鳴らす。どれも見せる・鳴らすだけで入力は止めない。
 */

interface ComboEntry {
  outcome: { correct: boolean } | null;
  /** 4択で答えた設問。報酬を控えめにする方針なので、連続には数えない（途切れもさせない） */
  byChoice?: boolean;
}

/** 札を出し始める連続数 */
export const COMBO_SHOW_FROM = 3;

/**
 * いまの連続正解数。答案を出題順に見て、採点済みの正解で1つ伸び、不正解で0に戻る。
 * 採点待ち（outcome が null）は飛ばす（AI 判定が後から返っても、返った時点で数え直す）。
 */
export function comboOf(entries: ComboEntry[]): number {
  let run = 0;
  for (const entry of entries) {
    if (!entry.outcome) continue;
    if (!entry.outcome.correct) run = 0;
    else if (!entry.byChoice) run += 1;
  }
  return run;
}

/** 札の段（0＝出さない・1＝3連〜・2＝5連〜・3＝10連〜・4＝20連〜） */
export function comboStage(combo: number): 0 | 1 | 2 | 3 | 4 {
  if (combo >= 20) return 4;
  if (combo >= 10) return 3;
  if (combo >= 5) return 2;
  if (combo >= COMBO_SHOW_FROM) return 1;
  return 0;
}

/** 節目の連続数か（5・10・20・30…）。節目で札を大きく跳ねさせ、ファンファーレを鳴らす */
export function isComboMilestone(combo: number): boolean {
  return combo === 5 || combo === 10 || (combo >= 20 && combo % 10 === 0);
}
