/**
 * 採掘の経済（鉱石の使い道）。掘った資源鉱石を払って、ツルハシを強くし、
 * 地上の集落に施設を建てる。
 *
 * - ツルハシ：段が上がると掘れる鉱石が増える（lib/mining.ts の ORE_PICKAXE）。
 *   ブロックの中身は掘れる鉱石の中だけから抽選される（弱いうちは石炭・鉄ばかり）
 * - 施設：建てると機能が開く（記録所＝進捗ページ・新語の発掘場＝小テスト・苦手特訓場＝小テストの確認テスト）
 * - 増産所：10段まで強化でき、1段ごとに下限（amountFloor）が上がる（正解1問の平均が約4%増える）。
 *   費用は1段ごとに 1.6 倍
 * - ツルハシと施設は、鉱石のほかに定着語数も要る（掘った量だけでなく、覚えた量で町が開く）
 *
 * 費用の目安：1問正解あたり平均 約940（配当表の期待値）、1日 30〜50問。着く日の試算は docs/MINING_ROADMAP.md。
 * 費用・下限の上げ幅は AMOUNT_SCALE（数の幅を変えたときの1振りの期待値の比を丸めた 8）を掛けて書く。配当表の幅を変えても、学習量に対する進み方を保つように掛け直す。
 * 既存の利用者も建設済みにはせず、それまで貯めた在庫で建てる。
 */

import {
  AMOUNT_FLOOR_MAX,
  AMOUNT_MAX,
  AMOUNT_SCALE,
  FacilityId,
  MiningState,
  PICKAXE_MAX,
  RESOURCE_ORES,
  ResourceId,
} from "./mining";

export type Cost = Partial<Record<ResourceId, number>>;

export interface Pickaxe {
  name: string;
  /** この段で新しく掘れる鉱石（石は初期で石炭・鉄） */
  unlocks: ResourceId[];
  /** この段へ上げる費用（石は初期なので空） */
  cost: Cost;
  /** この段へ上げるのに要る定着語数 */
  retained: number;
}

export const PICKAXES: Pickaxe[] = [
  { name: "石のツルハシ", unlocks: ["coal", "iron"], cost: {}, retained: 0 },
  {
    name: "鉄のツルハシ",
    unlocks: ["copper"],
    cost: { iron: 6_000 * AMOUNT_SCALE, coal: 4_000 * AMOUNT_SCALE },
    retained: 40,
  },
  {
    name: "鋼のツルハシ",
    unlocks: ["silver"],
    cost: { iron: 16_000 * AMOUNT_SCALE, copper: 6_000 * AMOUNT_SCALE, coal: 10_000 * AMOUNT_SCALE },
    retained: 120,
  },
  {
    name: "金剛のツルハシ",
    unlocks: ["gold"],
    cost: { silver: 5_000 * AMOUNT_SCALE, copper: 14_000 * AMOUNT_SCALE, iron: 30_000 * AMOUNT_SCALE },
    retained: 250,
  },
];

export interface Facility {
  id: FacilityId;
  name: string;
  /** 建てると開く機能 */
  feature: string;
  cost: Cost;
  /** 建てるのに要る定着語数 */
  retained: number;
}

export const FACILITIES: Facility[] = [
  { id: "survey", name: "記録所", feature: "進捗ページが開く", cost: { coal: 1_500 * AMOUNT_SCALE, iron: 1_000 * AMOUNT_SCALE }, retained: 20 },
  { id: "dressing", name: "苦手特訓場", feature: "小テストに確認テストが入る", cost: { coal: 6_000 * AMOUNT_SCALE, iron: 4_000 * AMOUNT_SCALE }, retained: 100 },
  { id: "prospect", name: "新語の発掘場", feature: "小テストが開く", cost: { iron: 4_000 * AMOUNT_SCALE, copper: 1_500 * AMOUNT_SCALE }, retained: 60 },
];

/** 増産所の1段目の費用。2段目からは 1.6 倍ずつ */
export const REFINERY_BASE_COST: Cost = { coal: 3_000 * AMOUNT_SCALE, iron: 2_400 * AMOUNT_SCALE };
export const REFINERY_COST_GROWTH = 1.6;
/**
 * 増産所1段ごとに上がる下限。1段で正解1問の平均が約4%増える。既存の下限も同じ比で
 * 掛け直すので、段の数と下限の対応（段 × この値）が移行の前後で崩れない
 */
export const REFINERY_FLOOR_STEP = 5 * AMOUNT_SCALE;
/** 増産所で上げられる下限の上限（10段。平均は約1.4倍まで） */
export const REFINERY_FLOOR_MAX = AMOUNT_FLOOR_MAX;
/** 増産所の段の上限 */
export const REFINERY_LEVEL_MAX = REFINERY_FLOOR_MAX / REFINERY_FLOOR_STEP;

/** 増産所を level 段から1段上げる費用 */
export function refineryCost(level: number): Cost {
  const factor = REFINERY_COST_GROWTH ** Math.max(0, level);
  const cost: Cost = {};
  for (const [id, n] of Object.entries(REFINERY_BASE_COST) as [ResourceId, number][]) {
    cost[id] = Math.round((n * factor) / 10) * 10;
  }
  return cost;
}

/** 増産所をこれ以上上げられないか */
export function refineryMaxed(state: MiningState): boolean {
  return state.amountFloor + REFINERY_FLOOR_STEP > Math.min(REFINERY_FLOOR_MAX, AMOUNT_MAX);
}

function costEntries(cost: Cost): [ResourceId, number][] {
  return RESOURCE_ORES.filter((ore) => (cost[ore.id] ?? 0) > 0).map((ore) => [
    ore.id,
    cost[ore.id] as number,
  ]);
}

export function canAfford(resources: Record<ResourceId, number>, cost: Cost): boolean {
  return costEntries(cost).every(([id, n]) => resources[id] >= n);
}

/** 費用に対する貯まり具合（0〜1）。足りている分だけを数える */
export function costProgress(resources: Record<ResourceId, number>, cost: Cost): number {
  const entries = costEntries(cost);
  const need = entries.reduce((sum, [, n]) => sum + n, 0);
  if (need === 0) return 1;
  const have = entries.reduce((sum, [id, n]) => sum + Math.min(resources[id], n), 0);
  return have / need;
}

function pay(state: MiningState, cost: Cost): MiningState | null {
  if (!canAfford(state.resources, cost)) return null;
  const resources = { ...state.resources };
  for (const [id, n] of costEntries(cost)) resources[id] -= n;
  return { ...state, resources };
}

/** 次のツルハシ。もう最上段なら null */
export function nextPickaxe(state: MiningState): Pickaxe | null {
  return state.pickaxe < PICKAXE_MAX ? PICKAXES[state.pickaxe + 1] : null;
}

/** ツルハシを1段上げる。鉱石か定着語数（retained）が足りなければ null */
export function upgradePickaxe(state: MiningState, retained: number): MiningState | null {
  const next = nextPickaxe(state);
  if (!next || retained < next.retained) return null;
  const paid = pay(state, next.cost);
  return paid && { ...paid, pickaxe: state.pickaxe + 1 };
}

export function hasFacility(state: MiningState | null, id: FacilityId): boolean {
  return state?.facilities.includes(id) === true;
}

/** 施設を建てる。建設済み・鉱石か定着語数（retained）が足りなければ null */
export function buildFacility(state: MiningState, id: FacilityId, retained: number): MiningState | null {
  const facility = FACILITIES.find((f) => f.id === id);
  if (!facility || hasFacility(state, id) || retained < facility.retained) return null;
  const paid = pay(state, facility.cost);
  return paid && { ...paid, facilities: [...state.facilities, id] };
}

/** 増産所を1段上げて下限を上げる。足りない・上限なら null */
export function upgradeRefinery(state: MiningState): MiningState | null {
  if (refineryMaxed(state)) return null;
  const paid = pay(state, refineryCost(state.refinery));
  return (
    paid && {
      ...paid,
      refinery: state.refinery + 1,
      amountFloor: state.amountFloor + REFINERY_FLOOR_STEP,
    }
  );
}
