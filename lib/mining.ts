/**
 * 採掘レイヤー（学習の上に乗せる継続用のゲーム層）。
 *
 * パチンコと同じく「抽選」と「射出」をずらしている：
 *   - 抽選：坑道の中身はユーザーごとのシードから深さごとに先に決まっている
 *     （blockAt）。何を掘り当てるかは、答え方では一切変わらない。
 *   - 射出：正解1問につき、ツルハシの「振り」を1回ぶん保留に積む（addSwings）。
 *     出題中は保留が溜まるだけで、掘らない（10問の流れを止めない）。
 *   - 消化：結果発表で保留を1振りずつ消化して掘り進み（digOne）、そこで初めて
 *     中身が出る。消化し切らずに次のセットへ進めば、残りは保留に持ち越す。
 *
 * 出てくるものは2系統：
 *   - 資源鉱石（石炭・鉄・銅・銀・金）：1振りでまとまった数（+15 など）が出て、
 *     数が積み上がる。まれに鉱脈（個数3倍）に当たる。
 *     使い道（経済）は保留中で、いまは貯めるだけ。
 *   - 標本鉱物（実在の鉱物 50 種）：図鑑のコンプリート用。
 *     地層ごとに分かれ、深い地層は「定着語数」で岩盤が割れるまで出てこない。
 *     図鑑の完成度の上限が、学習の定着に自然に縛られる。
 */

export type ResourceId = "coal" | "iron" | "copper" | "silver" | "gold";

export interface ResourceOre {
  id: ResourceId;
  name: string;
  /** 出現の重み（資源鉱石どうしの相対値） */
  weight: number;
  /** 1振りで出る個数の幅（両端を含む） */
  amount: [number, number];
  /** レア度（星の数 1〜5） */
  rarity: number;
  color: string;
}

/**
 * インフラ鉱石。1振りでまとまった数が出る（+15 のように数で手応えを出す）。
 * 珍しいものほど出にくく、出る数も少ない。
 */
export const RESOURCE_ORES: ResourceOre[] = [
  { id: "coal", name: "石炭", weight: 45, amount: [8, 30], rarity: 1, color: "#6b6b70" },
  { id: "iron", name: "鉄鉱石", weight: 30, amount: [5, 20], rarity: 1, color: "#b5694a" },
  { id: "copper", name: "銅鉱石", weight: 17, amount: [3, 12], rarity: 2, color: "#d08a4e" },
  { id: "silver", name: "銀鉱石", weight: 6, amount: [1, 6], rarity: 3, color: "#c9cfd6" },
  { id: "gold", name: "金鉱石", weight: 2, amount: [1, 3], rarity: 4, color: "#e8c547" },
];

/** 資源のブロックが「鉱脈」（個数が BONANZA_MULTIPLIER 倍）になる確率 */
export const BONANZA_RATE = 0.06;
export const BONANZA_MULTIPLIER = 3;

/** 標本鉱物のレア度（星の数）。地層が深いほど高い */
export function specimenRarity(specimen: Specimen): number {
  return specimen.stratum + 1;
}

export interface Specimen {
  id: string;
  name: string;
  formula: string;
  /** モース硬度 */
  hardness: string;
  /** 0〜4。深いほど珍しい */
  stratum: number;
  color: string;
}

export interface Stratum {
  name: string;
  /** この地層の岩盤が割れるのに要る定着語数（lib/retention.ts の isRetained） */
  retainedRequired: number;
}

export const STRATA: Stratum[] = [
  { name: "表土層", retainedRequired: 0 },
  { name: "砂岩層", retainedRequired: 50 },
  { name: "熱水鉱脈", retainedRequired: 200 },
  { name: "深部鉱床", retainedRequired: 500 },
  { name: "マントル捕獲岩", retainedRequired: 1000 },
];

const s = (
  stratum: number,
  id: string,
  name: string,
  formula: string,
  hardness: string,
  color: string,
): Specimen => ({ id, name, formula, hardness, stratum, color });

export const SPECIMENS: Specimen[] = [
  // 表土層
  s(0, "quartz", "石英", "SiO₂", "7", "#e8eef2"),
  s(0, "calcite", "方解石", "CaCO₃", "3", "#f1ead8"),
  s(0, "gypsum", "石膏", "CaSO₄·2H₂O", "2", "#efe9e1"),
  s(0, "halite", "岩塩", "NaCl", "2.5", "#f3d9d9"),
  s(0, "pyrite", "黄鉄鉱", "FeS₂", "6–6.5", "#d6c15a"),
  s(0, "magnetite", "磁鉄鉱", "Fe₃O₄", "5.5–6.5", "#55565c"),
  s(0, "orthoclase", "正長石", "KAlSi₃O₈", "6", "#e9c7a8"),
  s(0, "muscovite", "白雲母", "KAl₂(AlSi₃O₁₀)(OH)₂", "2.5", "#d8d3c0"),
  s(0, "talc", "滑石", "Mg₃Si₄O₁₀(OH)₂", "1", "#d9e6d6"),
  s(0, "hematite", "赤鉄鉱", "Fe₂O₃", "5.5–6.5", "#8e3b35"),
  // 砂岩層
  s(1, "fluorite", "蛍石", "CaF₂", "4", "#a98fe0"),
  s(1, "chalcopyrite", "黄銅鉱", "CuFeS₂", "3.5–4", "#c9a43c"),
  s(1, "galena", "方鉛鉱", "PbS", "2.5", "#8d929a"),
  s(1, "sphalerite", "閃亜鉛鉱", "ZnS", "3.5–4", "#9a6a35"),
  s(1, "malachite", "孔雀石", "Cu₂CO₃(OH)₂", "3.5–4", "#2f9e6b"),
  s(1, "azurite", "藍銅鉱", "Cu₃(CO₃)₂(OH)₂", "3.5–4", "#2b56b8"),
  s(1, "baryte", "重晶石", "BaSO₄", "3–3.5", "#e6dcc8"),
  s(1, "apatite", "燐灰石", "Ca₅(PO₄)₃(F,Cl,OH)", "5", "#5fb6a8"),
  s(1, "dolomite", "苦灰石", "CaMg(CO₃)₂", "3.5–4", "#ead7cf"),
  s(1, "almandine", "鉄礬柘榴石", "Fe₃Al₂(SiO₄)₃", "7–7.5", "#8f2335"),
  // 熱水鉱脈
  s(2, "cinnabar", "辰砂", "HgS", "2–2.5", "#c7342b"),
  s(2, "stibnite", "輝安鉱", "Sb₂S₃", "2", "#7f858c"),
  s(2, "realgar", "鶏冠石", "As₄S₄", "1.5–2", "#d9532c"),
  s(2, "orpiment", "石黄", "As₂S₃", "1.5–2", "#e8b33a"),
  s(2, "rhodochrosite", "菱マンガン鉱", "MnCO₃", "3.5–4", "#e07a8e"),
  s(2, "schorl", "鉄電気石", "NaFe₃Al₆(BO₃)₃Si₆O₁₈(OH)₄", "7", "#2c2d33"),
  s(2, "beryl", "緑柱石", "Be₃Al₂Si₆O₁₈", "7.5–8", "#7cc9a8"),
  s(2, "topaz", "トパーズ", "Al₂SiO₄(F,OH)₂", "8", "#e8c07a"),
  s(2, "sulfur", "自然硫黄", "S", "2", "#f0dc3c"),
  s(2, "celestine", "天青石", "SrSO₄", "3–3.5", "#a9c8e8"),
  // 深部鉱床
  s(3, "corundum", "コランダム", "Al₂O₃", "9", "#c23b5a"),
  s(3, "native-gold", "自然金", "Au", "2.5–3", "#f2c94c"),
  s(3, "native-silver", "自然銀", "Ag", "2.5–3", "#d7dbe0"),
  s(3, "native-copper", "自然銅", "Cu", "2.5–3", "#c8743a"),
  s(3, "smithsonite", "菱亜鉛鉱", "ZnCO₃", "4–4.5", "#8fd0c8"),
  s(3, "hemimorphite", "異極鉱", "Zn₄Si₂O₇(OH)₂·H₂O", "4.5–5", "#a6d6e8"),
  s(3, "kyanite", "藍晶石", "Al₂SiO₅", "4.5–7", "#4f78c8"),
  s(3, "lazurite", "青金石", "(Na,Ca)₈(AlSiO₄)₆(SO₄,S,Cl)₂", "5–5.5", "#2a3f9e"),
  s(3, "turquoise", "トルコ石", "CuAl₆(PO₄)₄(OH)₈·4H₂O", "5–6", "#46b8b0"),
  s(3, "scheelite", "灰重石", "CaWO₄", "4.5–5", "#e8dcae"),
  // マントル捕獲岩
  s(4, "diamond", "ダイヤモンド", "C", "10", "#e9f4fb"),
  s(4, "benitoite", "ベニト石", "BaTiSi₃O₉", "6–6.5", "#4a6fe0"),
  s(4, "chrysoberyl", "金緑石", "BeAl₂O₄", "8.5", "#c6c84a"),
  s(4, "native-platinum", "自然白金", "Pt", "4–4.5", "#b9bcc2"),
  s(4, "apophyllite", "魚眼石", "KCa₄Si₈O₂₀(F,OH)·8H₂O", "4.5–5", "#dff0ea"),
  s(4, "molybdenite", "輝水鉛鉱", "MoS₂", "1–1.5", "#8b95a8"),
  s(4, "opal", "蛋白石", "SiO₂·nH₂O", "5.5–6.5", "#cfe3ee"),
  s(4, "jadeite", "翡翠輝石", "NaAlSi₂O₆", "6–7", "#4fa36e"),
  s(4, "crocoite", "紅鉛鉱", "PbCrO₄", "2.5–3", "#e2552a"),
  s(4, "vanadinite", "褐鉛鉱", "Pb₅(VO₄)₃Cl", "3–4", "#c8462e"),
];

/** 1ブロックが標本鉱物の当たりである確率 */
export const SPECIMEN_RATE = 0.06;

export interface MiningState {
  /** ユーザーごとの坑道のシード。中身の抽選はここで先に決まっている */
  seed: number;
  /** 掘り進めたブロック数（＝深さ） */
  depth: number;
  /** 保留中のツルハシの振り。正解で積まれ、結果発表で消化される */
  pendingSwings: number;
  /** 資源鉱石の在庫（経済は保留。いまは貯めるだけ） */
  resources: Record<ResourceId, number>;
  /** 標本鉱物の所持数（id → 個数） */
  specimens: Record<string, number>;
}

export type Find =
  /** isNew：その資源を初めて手に入れた。bonanza：鉱脈（個数が倍増） */
  | { kind: "resource"; ore: ResourceOre; amount: number; isNew: boolean; bonanza: boolean }
  | { kind: "specimen"; specimen: Specimen; isNew: boolean };

export function emptyResources(): Record<ResourceId, number> {
  return { coal: 0, iron: 0, copper: 0, silver: 0, gold: 0 };
}

export function createMiningState(seed: number = randomSeed()): MiningState {
  return { seed, depth: 0, pendingSwings: 0, resources: emptyResources(), specimens: {} };
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff);
}

function nonNegInt(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** 保存値を検証して復元する。壊れていれば新しい坑道を作る */
export function normalizeMiningState(raw: unknown): MiningState {
  if (!raw || typeof raw !== "object") return createMiningState();
  const r = raw as Partial<MiningState>;
  const seed = Number(r.seed);
  if (!Number.isFinite(seed)) return createMiningState();
  const resources = emptyResources();
  for (const ore of RESOURCE_ORES) {
    resources[ore.id] = nonNegInt((r.resources as Record<string, unknown> | undefined)?.[ore.id]);
  }
  const specimens: Record<string, number> = {};
  for (const sp of SPECIMENS) {
    const count = nonNegInt((r.specimens as Record<string, unknown> | undefined)?.[sp.id]);
    if (count > 0) specimens[sp.id] = count;
  }
  return {
    seed: Math.floor(seed),
    depth: nonNegInt(r.depth),
    pendingSwings: nonNegInt(r.pendingSwings),
    resources,
    specimens,
  };
}

/** 32bit 整数ハッシュ（シード×深さ×用途 → [0,1)）。抽選を先に固定するためのもの */
export function hash01(seed: number, depth: number, salt: number): number {
  let h = (seed ^ Math.imul(depth + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 0x100000000;
}

export type Block =
  | { kind: "resource"; ore: ResourceOre; amount: number; bonanza: boolean }
  /** 標本の当たり。どの種かは掘った時点の解放状況と所持で決まる（roll は先に固定） */
  | { kind: "specimen"; roll: number };

/** その深さのブロックの中身。答え方に依らず、シードと深さだけで決まる */
export function blockAt(seed: number, depth: number): Block {
  if (hash01(seed, depth, 0) < SPECIMEN_RATE) {
    return { kind: "specimen", roll: hash01(seed, depth, 1) };
  }
  const total = RESOURCE_ORES.reduce((sum, ore) => sum + ore.weight, 0);
  let r = hash01(seed, depth, 2) * total;
  let ore = RESOURCE_ORES[0];
  for (const candidate of RESOURCE_ORES) {
    r -= candidate.weight;
    if (r < 0) {
      ore = candidate;
      break;
    }
  }
  const [min, max] = ore.amount;
  const base = min + Math.floor(hash01(seed, depth, 3) * (max - min + 1));
  const bonanza = hash01(seed, depth, 4) < BONANZA_RATE;
  return {
    kind: "resource",
    ore,
    amount: bonanza ? base * BONANZA_MULTIPLIER : base,
    bonanza,
  };
}

/** 定着語数で岩盤が割れている地層の数（1〜STRATA.length） */
export function unlockedStrata(retained: number): number {
  let n = 0;
  for (const stratum of STRATA) {
    if (retained >= stratum.retainedRequired) n += 1;
  }
  return Math.max(1, n);
}

/**
 * 標本の当たりを種へ解決する。解放済みの地層の中で、まだ持っていない種を
 * 優先する（コンプリートが重複で止まらないように）。全部持っていれば重複。
 */
export function resolveSpecimen(
  roll: number,
  retained: number,
  owned: Record<string, number>,
): Specimen {
  const open = unlockedStrata(retained);
  const candidates = SPECIMENS.filter((sp) => sp.stratum < open);
  const missing = candidates.filter((sp) => !owned[sp.id]);
  const pool = missing.length > 0 ? missing : candidates;
  return pool[Math.min(pool.length - 1, Math.floor(roll * pool.length))];
}

/** 正解ぶんの振りを保留に積む */
export function addSwings(state: MiningState, count: number): MiningState {
  if (count <= 0) return state;
  return { ...state, pendingSwings: state.pendingSwings + Math.floor(count) };
}

/** 保留を1振り消化して1ブロック掘る。保留が無ければ null */
export function digOne(
  state: MiningState,
  retained: number,
): { state: MiningState; find: Find } | null {
  if (state.pendingSwings <= 0) return null;
  const block = blockAt(state.seed, state.depth);
  const next: MiningState = {
    ...state,
    depth: state.depth + 1,
    pendingSwings: state.pendingSwings - 1,
  };
  if (block.kind === "resource") {
    const had = state.resources[block.ore.id];
    next.resources = { ...state.resources, [block.ore.id]: had + block.amount };
    return {
      state: next,
      find: {
        kind: "resource",
        ore: block.ore,
        amount: block.amount,
        isNew: had === 0,
        bonanza: block.bonanza,
      },
    };
  }
  const specimen = resolveSpecimen(block.roll, retained, state.specimens);
  const had = state.specimens[specimen.id] ?? 0;
  next.specimens = { ...state.specimens, [specimen.id]: had + 1 };
  return { state: next, find: { kind: "specimen", specimen, isNew: had === 0 } };
}

/** 図鑑の完成度（持っている種の数） */
export function countCollected(state: MiningState): number {
  return SPECIMENS.filter((sp) => (state.specimens[sp.id] ?? 0) > 0).length;
}
