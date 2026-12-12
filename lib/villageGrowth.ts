/**
 * 集落の育ち（見た目だけ。学習・採掘の抽選には何も効かせない）。
 *
 * 工業（施設・ツルハシ・増産所・ドリル）を進めるほど、集落の奥に家並みが増える。
 * 鉱石を貯めて建てたものが「町が大きくなる」形で目に見えるようにする
 * （ツルハシ・施設を買い終えたあと、鉱石の使い道が鉱石を増やすことだけに閉じていたため）。
 */
import { drillTotalLevel } from "./drills";
import { MiningState } from "./mining";

/** 増産所の段は何度でも上げられるので、育ちに数えるのはここまで */
export const GROWTH_REFINERY_CAP = 5;
/** ドリルの Lv 合計は、この数ごとに 1 と数える（100段で 10） */
export const GROWTH_DRILL_LEVELS_PER_POINT = 10;

/**
 * 工業の進み具合（0〜31）。施設 3・ツルハシ 3・増産所 5（頭打ち）・ドリルの枠 10・
 * ドリルの Lv 合計 10（10段ごとに1）
 */
export function industryScore(state: MiningState): number {
  return (
    state.facilities.length +
    state.pickaxe +
    Math.min(state.refinery, GROWTH_REFINERY_CAP) +
    state.drillSlots +
    Math.floor(drillTotalLevel(state) / GROWTH_DRILL_LEVELS_PER_POINT)
  );
}

/**
 * n 軒目の家が建つ工業の進み具合。最初の施設で1軒目が建ち、後ろほど間が空く
 * （ドリルを進めるほど家が増え、最後の1軒はほぼ全部を建て終えたころ）
 */
export const HOUSE_THRESHOLDS = [1, 4, 8, 12, 17, 23, 29] as const;
export const HOUSE_MAX = HOUSE_THRESHOLDS.length;

/** いま建っている家の数（0〜HOUSE_MAX） */
export function houseCount(state: MiningState): number {
  const score = industryScore(state);
  return HOUSE_THRESHOLDS.filter((t) => score >= t).length;
}

/** 次の家までの進み具合（0〜1）。全部建っていれば null */
export function nextHouseProgress(state: MiningState): number | null {
  const built = houseCount(state);
  if (built >= HOUSE_MAX) return null;
  const from = built === 0 ? 0 : HOUSE_THRESHOLDS[built - 1];
  const to = HOUSE_THRESHOLDS[built];
  return (industryScore(state) - from) / (to - from);
}
