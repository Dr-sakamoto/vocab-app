/**
 * 集落を見つけてもらうための合図（出題を止めない。押すものも足さない）。
 *
 * - 次の目標（`nextVillageGoal`）：坑道の断面の上の帯に「次は何まで何%」を出す。
 *   ツルハシを最上段まで上げたあとも、ドリル（土地・建設・強化）へ目標を続ける。
 *   以前はツルハシが最上段になると集落の話が出題画面から消えていた
 * - 入口の点（`villageHasNews`・`drillsFullAt`）：集落の入口（家のアイコン）に小さな点を付ける。
 *   建てられる物があるとき（施設・ツルハシ・土地・ドリル）と、ドリルの回収分が上限までたまったとき。
 *   増産所は何度でも強化でき、すぐ「いつも建てられる」状態になるので数えない（点が意味を失う）
 */
import {
  DRILL_LEVEL_MAX,
  DRILL_MAX_HOURS,
  DRILL_SLOTS,
  drillBlockedBy,
  drillLandCost,
  drillRetainedRequired,
  drillStepCost,
  drillTotalLevel,
  nextDrillStep,
  openDrillSlot,
} from "./drills";
import { FACILITIES, buildFacility, costProgress, nextPickaxe, upgradePickaxe } from "./mineEconomy";
import { MiningState } from "./mining";

const HOUR_MS = 3_600_000;

export type VillageGoal =
  /** 次のツルハシ（level はその段） */
  | { kind: "pickaxe"; name: string; level: number; progress: number }
  /** 次のドリルの枠（土地代） */
  | { kind: "drillLand"; name: string; progress: number }
  /** 次のドリルの建設・強化（step は全体の通し番号 1〜100） */
  | { kind: "drill"; name: string; step: number; progress: number };

/** 開いた枠に、まだ上げられるドリルがあるか */
function hasRoomInOpenSlots(state: MiningState): boolean {
  return state.drills.some((lv, slot) => slot < state.drillSlots && lv < DRILL_LEVEL_MAX);
}

/** 鉱石と定着語数のうち、足りないほうの貯まり具合（鉱石だけ貯まって100%に見えないように） */
function goalProgress(ores: number, retained: number, needed: number): number {
  return needed <= 0 ? ores : Math.min(ores, retained / needed);
}

/**
 * 次の目標。ツルハシ → ドリル（開いた枠に空きがあれば建設・強化、無ければ次の土地）の順。
 * 全部終わっていれば null
 */
export function nextVillageGoal(state: MiningState, retained: number): VillageGoal | null {
  const pickaxe = nextPickaxe(state);
  if (pickaxe) {
    return {
      kind: "pickaxe",
      name: pickaxe.name,
      level: state.pickaxe + 1,
      progress: goalProgress(costProgress(state.resources, pickaxe.cost), retained, pickaxe.retained),
    };
  }
  const step = nextDrillStep(state);
  if (step !== null && hasRoomInOpenSlots(state)) {
    return {
      kind: "drill",
      name: drillTotalLevel(state) === 0 ? "ドリルの建設" : "ドリルの強化",
      step,
      progress: goalProgress(
        costProgress(state.resources, drillStepCost(step)),
        retained,
        drillRetainedRequired(step),
      ),
    };
  }
  if (state.drillSlots < DRILL_SLOTS) {
    return {
      kind: "drillLand",
      name: state.drillSlots === 0 ? "ドリルの土地" : "次のドリルの土地",
      progress: costProgress(state.resources, drillLandCost(state.drillSlots + 1)),
    };
  }
  return null;
}

/** いま集落で建てられる物があるか（増産所は数えない） */
export function villageHasNews(state: MiningState, retained: number): boolean {
  if (FACILITIES.some((f) => buildFacility(state, f.id, retained) !== null)) return true;
  if (upgradePickaxe(state, retained) !== null) return true;
  if (openDrillSlot(state) !== null) return true;
  return state.drills.some((_, slot) => drillBlockedBy(state, slot, retained) === "ok");
}

/**
 * ドリルの回収分が上限（DRILL_MAX_HOURS）までたまる時刻。ドリルが無い・止まっている・
 * 石炭が無い（回収しても何も入らない）なら null
 */
export function drillsFullAt(state: MiningState): number | null {
  if (drillTotalLevel(state) === 0 || state.drillsAt <= 0 || state.drillsPausedAt > 0) return null;
  if (state.resources.coal <= 0) return null;
  return state.drillsAt + DRILL_MAX_HOURS * HOUR_MS;
}
