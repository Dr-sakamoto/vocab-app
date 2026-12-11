/**
 * 掘り当てたもののレア度の見せ方（採掘レイヤーの演出。抽選も数も変えない）。
 *
 * 数（+532 や +999,999）は毎問出るうえ幅が広く、数だけではありがたみが伝わりにくい。
 * そこでソシャゲのガチャのように、レア度ごとに決まった色と格（N〜UR）を付けて、
 * 「何が出たか」をひと目で分かるようにする。色はレア度だけで決まり、配当の段（数の桁）とは別の軸。
 *
 * - ★1 N（灰）・★2 R（緑）・★3 SR（青）・★4 SSR（紫）・★5 UR（金＋虹）
 * - ★3 以上は掘った瞬間に鉱石から光の柱が立つ（色で格が分かる）
 * - ★4 以上は石板の縁がその色で光り、帯に光が走る
 * - 標本鉱物は図鑑の収集物なので、星が少なくても SR（★3）以上の色で見せる（星の数はそのまま）
 */

import { specimenRarity, type Find } from "./mining";

export type RarityRank = 1 | 2 | 3 | 4 | 5;

export interface RarityLook {
  /** 格の表記（ガチャの N / R / SR / SSR / UR） */
  label: string;
  /** 星・帯・光の柱の色 */
  color: string;
  /** 格の札の地の色（石板の灰色の上で読めるよう、color より濃く塗る） */
  chip: string;
  /** 格の札の文字の色 */
  chipInk: string;
  /** 光の柱を立てるか（★3 以上） */
  pillar: boolean;
  /** 石板の縁を光らせ、帯に光を走らせるか（★4 以上） */
  shine: boolean;
  /** 虹色にするか（★5） */
  rainbow: boolean;
}

export const RARITY_LOOKS: Record<RarityRank, RarityLook> = {
  1: { label: "N", color: "#9aa1a9", chip: "#5c636b", chipInk: "#ffffff", pillar: false, shine: false, rainbow: false },
  2: { label: "R", color: "#46b37a", chip: "#1f8a52", chipInk: "#ffffff", pillar: false, shine: false, rainbow: false },
  3: { label: "SR", color: "#3d8bfd", chip: "#1d5fd6", chipInk: "#ffffff", pillar: true, shine: false, rainbow: false },
  4: { label: "SSR", color: "#b06cff", chip: "#7a2fd6", chipInk: "#ffffff", pillar: true, shine: true, rainbow: false },
  5: { label: "UR", color: "#f5bd2c", chip: "#f5bd2c", chipInk: "#12141a", pillar: true, shine: true, rainbow: true },
};

/** 標本鉱物を見せるときの最低の格（図鑑の収集物は資源鉱石より格上に見せる） */
export const SPECIMEN_MIN_RANK: RarityRank = 3;

/** 星の数（1〜5 の外は丸める）を格にする */
export function rarityRank(stars: number): RarityRank {
  const n = Math.round(Number.isFinite(stars) ? stars : 1);
  return Math.max(1, Math.min(5, n)) as RarityRank;
}

/** 見せる格。標本は SPECIMEN_MIN_RANK 以上に引き上げる */
export function displayRank(stars: number, specimen: boolean): RarityRank {
  const rank = rarityRank(stars);
  return specimen ? (Math.max(rank, SPECIMEN_MIN_RANK) as RarityRank) : rank;
}

/** 掘ったものの見せる格（資源は鉱石の星、標本は地層の星を SR 以上に引き上げる） */
export function findDisplayRank(find: Find): RarityRank {
  return find.kind === "resource"
    ? displayRank(find.ore.rarity, false)
    : displayRank(specimenRarity(find.specimen), true);
}

export function rarityLook(rank: RarityRank): RarityLook {
  return RARITY_LOOKS[rank];
}

/**
 * 星が1つずつ点く時間割（採点が返ってからの秒）。i 番目（0 始まり）の星が点く時刻。
 * ガチャの「★が1つずつ増えていく」間。画面の星と効果音（lib/mineSound.ts の playRarity）をそろえる
 */
export const STAR_FIRST_SEC = 0.15;
export const STAR_STEP_SEC = 0.09;

export function starDelaySec(index: number): number {
  return STAR_FIRST_SEC + Math.max(0, index) * STAR_STEP_SEC;
}
