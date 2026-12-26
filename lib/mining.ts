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
 *   - 資源鉱石（石炭・鉄・銅・銀・金）：1振りで1種類、数は 1〜9,999 の幅で
 *     振れる（下限は強化で上がる）。数が積み上がる。
 *     使い道（経済）は保留中で、いまは貯めるだけ。
 *   - 標本（カタカナで覚えやすい実在の宝石 50 種）：図鑑のコンプリート用。
 *     地層ごとに分かれ、深い地層は「定着語数」で岩盤が割れるまで出てこない。
 *     図鑑の完成度の上限が、学習の定着に自然に縛られる。
 */

export type ResourceId = "coal" | "iron" | "copper" | "silver" | "gold";

/** ドリルが掘れる鉱石の種類（石炭は手掘りだけ。lib/drills.ts） */
export type DrillKind = "iron" | "copper" | "silver" | "gold";
export const DRILL_KINDS: DrillKind[] = ["iron", "copper", "silver", "gold"];

export interface ResourceOre {
  id: ResourceId;
  name: string;
  /** 出現の重み（資源鉱石どうしの相対値） */
  weight: number;
  /** レア度（星の数 1〜4。★5 は宝石だけ）。SR 以上（★3〜）は銀からで、たまにしか出ない */
  rarity: number;
  /**
   * 1個あたりの価値の倍率。数の振れ幅は全種類同じ（1〜9,999）なので、
   * 珍しさの差はここ（と使い道）で付ける
   */
  value: number;
  color: string;
}

/**
 * インフラ鉱石。1振りで出るのは1種類で、数は種類に依らず AMOUNT_MAX までの
 * 広い幅で振れる（毎問の手応えを数の振れ幅で出す）。種類の珍しさは出やすさだけで決める。
 */
export const RESOURCE_ORES: ResourceOre[] = [
  { id: "coal", name: "石炭", weight: 45, rarity: 1, value: 1, color: "#6b6b70" },
  { id: "iron", name: "鉄鉱石", weight: 30, rarity: 1, value: 2, color: "#b5694a" },
  { id: "copper", name: "銅鉱石", weight: 17, rarity: 2, value: 5, color: "#d08a4e" },
  { id: "silver", name: "銀鉱石", weight: 6, rarity: 3, value: 20, color: "#c9cfd6" },
  { id: "gold", name: "金鉱石", weight: 2, rarity: 4, value: 100, color: "#e8c547" },
];

/**
 * その鉱石を掘るのに要るツルハシの段（lib/mineEconomy.ts の PICKAXES）。
 * 石（0）：石炭・鉄、鉄（1）：銅、鋼（2）：銀、金剛（3）：金
 */
export const ORE_PICKAXE: Record<ResourceId, number> = {
  coal: 0,
  iron: 0,
  copper: 1,
  silver: 2,
  gold: 3,
};

/** ツルハシの段の上限（金剛） */
export const PICKAXE_MAX = 3;

/**
 * そのツルハシで掘れる鉱石。ブロックの中身はこの中からだけ抽選される
 * （弱いツルハシでは石炭・鉄ばかりで、強くなるほど銅・銀・金が混ざる）。
 */
export function minableOres(pickaxe: number): ResourceOre[] {
  return RESOURCE_ORES.filter((ore) => ORE_PICKAXE[ore.id] <= pickaxe);
}

/** 施設（lib/mineEconomy.ts の FACILITIES）の id */
export type FacilityId = "survey" | "dressing" | "prospect";
export const FACILITY_IDS: FacilityId[] = ["survey", "dressing", "prospect"];

/** 資源の在庫の価値の合計（数 × 鉱石ごとの倍率） */
export function resourceValue(resources: Record<ResourceId, number>): number {
  return RESOURCE_ORES.reduce((sum, ore) => sum + (resources[ore.id] ?? 0) * ore.value, 0);
}

/** 1振りで出る資源の数の上限。幅は最初から最後まで変わらない */
export const AMOUNT_MAX = 9_999;

export type PayoutTierId = "small" | "mid" | "big" | "huge" | "max";

export interface PayoutTier {
  id: PayoutTierId;
  /** 石板に出す名前（小・中は出さない） */
  label: string;
  /** この段に当たる確率 */
  chance: number;
  /** 下限 0 のときの数の幅（両端を含む） */
  min: number;
  max: number;
}

/**
 * 配当表。数は 1〜9,999 の中で完結させる。ふだんは3桁以下に抑え、まれに4桁へ跳ねる。
 * 行は重ならず、境目を1.1倍以上あける（500→1,000・3,000→5,000・7,500→9,000・9,000→9,999）。
 * 数の桁の差は小さいので、大当たり以上は演出（金色・札・逆転・予告）で見せる。
 * 大当たり以上は合わせて約5%（20問に1回くらい）に絞り、出るたびに特別にする。
 * 特大は 9,000 ちょうど、9,999 ちょうどは MAX として別枠にする。
 * 先頭は必ず「普通」。
 */
export const PAYOUT_TIERS: PayoutTier[] = [
  { id: "small", label: "", chance: 0.749, min: 1, max: 500 },
  { id: "mid", label: "", chance: 0.2, min: 1_000, max: 3_000 },
  { id: "big", label: "大当たり", chance: 0.04, min: 5_000, max: 7_500 },
  { id: "huge", label: "特大", chance: 0.01, min: 9_000, max: 9_000 },
  { id: "max", label: "MAX", chance: 0.001, min: AMOUNT_MAX, max: AMOUNT_MAX },
];

/**
 * 以前の配当表（幅 0〜1000）。確率は同じ。経済の費用と既存の在庫を掛け直す倍率
 * （AMOUNT_SCALE）を、新旧の期待値の比から出すためだけに残す。
 */
export const LEGACY_PAYOUT_TIERS: PayoutTier[] = [
  { id: "small", label: "", chance: 0.74, min: 1, max: 99 },
  { id: "mid", label: "", chance: 0.2, min: 100, max: 299 },
  { id: "big", label: "大当たり", chance: 0.045, min: 500, max: 899 },
  { id: "huge", label: "特大", chance: 0.012, min: 900, max: 999 },
  { id: "max", label: "MAX", chance: 0.003, min: 1000, max: 1000 },
];

/** 配当表の1振りの期待値（下限 0・苦手や取り返せの上乗せなし） */
export function expectedPayout(tiers: PayoutTier[] = PAYOUT_TIERS): number {
  return tiers.reduce((sum, t) => sum + (t.chance * (t.min + t.max)) / 2, 0);
}

/**
 * 1振りの期待値の新旧の比（expectedPayout(PAYOUT_TIERS) / expectedPayout(LEGACY_PAYOUT_TIERS)
 * ≒ 938 / 122.8 ≒ 7.6）を丸めた倍率。経済の費用・産出・下限の上げ幅は、以前（幅 0〜1000 のころ）の
 * 値のこの倍。既存の在庫の移行（normalizeMiningState）にも使い、学習量に対する進み方を保つ。
 */
export const AMOUNT_SCALE = 8;

/** 幅が 0〜999,999 だったころの倍率（版 2 の保存値を今の単位へ掛け直すためだけに残す） */
export const AMOUNT_SCALE_V2 = 220;

/**
 * 資源の数の単位の版。1：幅 0〜1000 のころ、2：幅 0〜999,999（以前の値の 220 倍）、
 * 3：幅 1〜9,999（以前の値の AMOUNT_SCALE 倍）、4：数の単位は 3 と同じで、増産所の下限だけ半減。古い版の保存値は、読み込むときに1回だけ今の単位へ掛け直す。
 */
export const AMOUNT_VERSION = 4;

/** 増産所で上げられる下限の上限（配当表の幅を潰さない。以前は 4,000 で、平均が約5倍になっていた） */
export const AMOUNT_FLOOR_MAX = 50 * AMOUNT_SCALE;

/** 版 3 までの保存値の下限に掛ける倍率（増産所1段の上げ幅を 80 → 40 に半減したぶん） */
const FLOOR_STEP_RATIO_V4 = 0.5;

/** 版 version の保存値を今の単位へ掛け直す倍率 */
function migrationFactor(version: number): number {
  if (version >= 3) return 1;
  if (version >= 2) return AMOUNT_SCALE / AMOUNT_SCALE_V2;
  return AMOUNT_SCALE;
}

/** 抽選値 [0,1) → 配当表の段と、下限 0 のときの数 */
export function payoutOf(roll: number): { tier: PayoutTier; base: number } {
  let rest = Math.max(0, Math.min(0.999999, roll));
  for (const tier of PAYOUT_TIERS) {
    if (rest < tier.chance) {
      const within = rest / tier.chance;
      const base = tier.min + Math.min(tier.max - tier.min, Math.floor(within * (tier.max - tier.min + 1)));
      return { tier, base };
    }
    rest -= tier.chance;
  }
  const last = PAYOUT_TIERS[PAYOUT_TIERS.length - 1];
  return { tier: last, base: last.max };
}

/**
 * 1振りで出る数。配当表で 1〜9,999 の数を決め、amountFloor（強化で上がる下限）から
 * AMOUNT_MAX までの幅へ縮める。下限が上がっても段の確率と順序は変わらず、上限も変わらない。
 * roll は坑道に先に埋まっている値（blockAt）。
 */
export function rollAmount(roll: number, amountFloor: number): number {
  const floor = clampFloor(amountFloor);
  const { base } = payoutOf(roll);
  return floor + Math.round((base * (AMOUNT_MAX - floor)) / AMOUNT_MAX);
}

/** 下限 amountFloor のときの、正解1問で掘れる数の平均（苦手・確変の上乗せなし。集落の表示用） */
export function averageAmount(amountFloor: number): number {
  const floor = clampFloor(amountFloor);
  return Math.round(floor + (expectedPayout() * (AMOUNT_MAX - floor)) / AMOUNT_MAX);
}

/** 苦手な語の上乗せを抽選値に掛ける */
function boostRoll(seed: number, depth: number, weak: boolean): number {
  return weak
    ? Math.max(hash01(seed, depth, 3), hash01(seed, depth, 5))
    : hash01(seed, depth, 3);
}

function clampFloor(value: number): number {
  return Math.max(0, Math.min(AMOUNT_MAX, Math.floor(value)));
}

/** 標本（宝石）のレア度（星の数）。浅い2層は★4、ルビー・サファイアのある層から下は★5 */
export function specimenRarity(specimen: Specimen): number {
  return specimen.stratum < 2 ? 4 : 5;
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
  s(0, "gem-crystal", "クリスタル", "SiO₂", "7", "#e8eef2"),
  s(0, "gem-amethyst", "アメジスト", "SiO₂", "7", "#9b6fd0"),
  s(0, "gem-citrine", "シトリン", "SiO₂", "7", "#ecc04a"),
  s(0, "gem-rose-quartz", "ローズクォーツ", "SiO₂", "7", "#f0b8c4"),
  s(0, "gem-onyx", "オニキス", "SiO₂", "6.5–7", "#2b2b30"),
  s(0, "gem-tigers-eye", "タイガーアイ", "SiO₂", "6.5–7", "#b07a2c"),
  s(0, "gem-agate", "アゲート", "SiO₂", "6.5–7", "#c98f6b"),
  s(0, "gem-jasper", "ジャスパー", "SiO₂", "6.5–7", "#a8482f"),
  s(0, "gem-carnelian", "カーネリアン", "SiO₂", "6.5–7", "#d9602f"),
  s(0, "gem-garnet", "ガーネット", "Fe₃Al₂(SiO₄)₃", "7–7.5", "#8f2335"),
  // 砂岩層
  s(1, "gem-fluorite", "フローライト", "CaF₂", "4", "#a98fe0"),
  s(1, "gem-lapis-lazuli", "ラピスラズリ", "(Na,Ca)₈(AlSiO₄)₆(SO₄,S,Cl)₂", "5–5.5", "#2a3f9e"),
  s(1, "gem-turquoise", "ターコイズ", "CuAl₆(PO₄)₄(OH)₈·4H₂O", "5–6", "#46b8b0"),
  s(1, "gem-moonstone", "ムーンストーン", "KAlSi₃O₈", "6–6.5", "#dfe6f0"),
  s(1, "gem-malachite", "マラカイト", "Cu₂CO₃(OH)₂", "3.5–4", "#2f9e6b"),
  s(1, "gem-peridot", "ペリドット", "(Mg,Fe)₂SiO₄", "6.5–7", "#a6c83c"),
  s(1, "gem-amber", "アンバー", "C₁₀H₁₆O", "2–2.5", "#e09a2c"),
  s(1, "gem-pearl", "パール", "CaCO₃", "2.5–4.5", "#f4ece4"),
  s(1, "gem-labradorite", "ラブラドライト", "(Ca,Na)(Al,Si)₄O₈", "6–6.5", "#5a7d92"),
  s(1, "gem-tourmaline", "トルマリン", "Na(Li,Al)₃Al₆(BO₃)₃Si₆O₁₈(OH)₄", "7–7.5", "#d8628c"),
  // 熱水鉱脈
  s(2, "gem-ruby", "ルビー", "Al₂O₃", "9", "#d11f45"),
  s(2, "gem-sapphire", "サファイア", "Al₂O₃", "9", "#2450c8"),
  s(2, "gem-aquamarine", "アクアマリン", "Be₃Al₂Si₆O₁₈", "7.5–8", "#8fd6e4"),
  s(2, "gem-sunstone", "サンストーン", "(Na,Ca)(Al,Si)₄O₈", "6–6.5", "#e88a4c"),
  s(2, "gem-inca-rose", "インカローズ", "MnCO₃", "3.5–4", "#e07a8e"),
  s(2, "gem-apatite", "アパタイト", "Ca₅(PO₄)₃(F,Cl,OH)", "5", "#3fb0b8"),
  s(2, "gem-zircon", "ジルコン", "ZrSiO₄", "7.5", "#b8dcea"),
  s(2, "gem-topaz", "トパーズ", "Al₂SiO₄(F,OH)₂", "8", "#e8b060"),
  s(2, "gem-iolite", "アイオライト", "Mg₂Al₄Si₅O₁₈", "7–7.5", "#5a5cae"),
  s(2, "gem-azurite", "アズライト", "Cu₃(CO₃)₂(OH)₂", "3.5–4", "#2b56b8"),
  // 深部鉱床
  s(3, "gem-emerald", "エメラルド", "Be₃Al₂Si₆O₁₈", "7.5–8", "#12a05c"),
  s(3, "gem-opal", "オパール", "SiO₂·nH₂O", "5.5–6.5", "#cfe3ee"),
  s(3, "gem-tanzanite", "タンザナイト", "Ca₂Al₃(SiO₄)₃(OH)", "6–7", "#5048c0"),
  s(3, "gem-spinel", "スピネル", "MgAl₂O₄", "8", "#e0405c"),
  s(3, "gem-morganite", "モルガナイト", "Be₃Al₂Si₆O₁₈", "7.5–8", "#f2bca8"),
  s(3, "gem-kunzite", "クンツァイト", "LiAlSi₂O₆", "6.5–7", "#dca0d8"),
  s(3, "gem-cats-eye", "キャッツアイ", "BeAl₂O₄", "8.5", "#c0b040"),
  s(3, "gem-jade", "ヒスイ", "NaAlSi₂O₆", "6–7", "#4fa36e"),
  s(3, "gem-heliodor", "ヘリオドール", "Be₃Al₂Si₆O₁₈", "7.5–8", "#ecd84c"),
  s(3, "gem-sphene", "スフェーン", "CaTiSiO₅", "5–5.5", "#a8b030"),
  // マントル捕獲岩
  s(4, "gem-diamond", "ダイヤモンド", "C", "10", "#e9f4fb"),
  s(4, "gem-alexandrite", "アレキサンドライト", "BeAl₂O₄", "8.5", "#3c8c78"),
  s(4, "gem-paraiba", "パライバトルマリン", "Na(Li,Al)₃Al₆(BO₃)₃Si₆O₁₈(OH)₄", "7–7.5", "#20d0d0"),
  s(4, "gem-black-opal", "ブラックオパール", "SiO₂·nH₂O", "5.5–6.5", "#28344c"),
  s(4, "gem-pink-diamond", "ピンクダイヤモンド", "C", "10", "#f8b4cc"),
  s(4, "gem-blue-diamond", "ブルーダイヤモンド", "C", "10", "#7cb0e8"),
  s(4, "gem-star-ruby", "スタールビー", "Al₂O₃", "9", "#a01838"),
  s(4, "gem-star-sapphire", "スターサファイア", "Al₂O₃", "9", "#3c5c98"),
  s(4, "gem-padparadscha", "パパラチア", "Al₂O₃", "9", "#f48c6c"),
  s(4, "gem-red-beryl", "レッドベリル", "Be₃Al₂Si₆O₁₈", "7.5–8", "#c82840"),
];

/**
 * 以前の標本鉱物（方解石・輝安鉱など）の id。並びは SPECIMENS と同じで、同じ位置の宝石に置き換える
 * （地層ごとの集めた数が変わらない）。保存値の移行（normalizeMiningState）のためだけに残す
 */
export const LEGACY_SPECIMEN_IDS: string[] = [
  "quartz", "calcite", "gypsum", "halite", "pyrite",
  "magnetite", "orthoclase", "muscovite", "talc", "hematite",
  "fluorite", "chalcopyrite", "galena", "sphalerite", "malachite",
  "azurite", "baryte", "apatite", "dolomite", "almandine",
  "cinnabar", "stibnite", "realgar", "orpiment", "rhodochrosite",
  "schorl", "beryl", "topaz", "sulfur", "celestine",
  "corundum", "native-gold", "native-silver", "native-copper", "smithsonite",
  "hemimorphite", "kyanite", "lazurite", "turquoise", "scheelite",
  "diamond", "benitoite", "chrysoberyl", "native-platinum", "apophyllite",
  "molybdenite", "opal", "jadeite", "crocoite", "vanadinite",
];

/** 1ブロックが標本（宝石）の当たりである確率。1日40問で1個前後に絞り、出たら特別にする */
export const SPECIMEN_RATE = 0.02;

/**
 * 4択の正解で標本のブロックを掘れる確率。記述式は必ず掘れるので、4択はやや薄くする。
 * 掘れるかは深さだけで決まる（答え直しても変わらない）。
 */
export const CHOICE_SPECIMEN_CHANCE = 0.5;

/** 4択の正解で、そのブロックの標本を掘れるか */
export function choiceDigsSpecimen(seed: number, depth: number): boolean {
  return hash01(seed, depth, 29) < CHOICE_SPECIMEN_CHANCE;
}

/**
 * 天井。標本鉱物を手に入れないまま、この振り数に届いたブロックは標本が確定する。
 * 届いたブロックを外しても（不正解）数え直さず、手に入れるまで確定が続く。
 */
export const CEILING_SWINGS = 180;

/**
 * 問題が出た瞬間（深さの割り当て）に決まる、そのブロックへの上乗せ。
 * 苦手・取り返せ（語で決まる）とは別に、坑道の進み具合で決まるもの。
 */
export interface BlockBonus {
  /** 天井に届いたブロック。標本が確定する */
  ceiling?: boolean;
  /** 確変中に割り当てたブロック。下限 +66,000・標本の当たり率 ×3 */
  fever?: boolean;
}

/** 熱ゲージの満タン。正解1問で1たまり、減らない。満タンで確変の突入抽選に入り、次の周へ */
export const HEAT_MAX = 15;
/** 確変の突入抽選（熱ゲージ満タン・MAX を引いたとき）の当選率 */
export const FEVER_ENTRY_CHANCE = 1 / 3;
/** 確変1回ぶんの問題数 */
export const FEVER_LENGTH = 10;
/** 確変の10問が終わるたびの継続率 */
export const FEVER_CONTINUE_CHANCE = 0.65;
/** 確変中の下限の上乗せ（以前の +300 の AMOUNT_SCALE 倍。数の幅が 9,999 までなので約4分の1の高さ） */
export const FEVER_FLOOR_BONUS = 300 * AMOUNT_SCALE;
/** 確変中の標本の当たり率の倍率 */
export const FEVER_SPECIMEN_MULTIPLIER = 3;

/**
 * 確変の出来事（画面に一言出す）。enter：突入、miss：突入抽選に外れた、
 * continue：継続、end：終了
 */
export type FeverEvent = "enter" | "miss" | "continue" | "end";

/**
 * 苦手な語（定着 Lv.1〜2）に正解したときの上乗せ。
 * 数は抽選値を2回振って高いほうを取り（下限〜上限の幅はそのまま、上に寄る）、
 * 標本の当たり率は倍にする。苦手な語ほど答えたくなるように。
 */
export const WEAK_SPECIMEN_MULTIPLIER = 2;

export interface MiningState {
  /**
   * 資源の数の単位の版（AMOUNT_VERSION）。無い・古い保存値は、読み込むときに在庫と
   * 下限を今の単位へ掛け直してから今の版を付ける（二重には掛からない）
   */
  amountVersion: number;
  /** ユーザーごとの坑道のシード。中身の抽選はここで先に決まっている */
  seed: number;
  /** 掘り進めたブロック数（＝深さ） */
  depth: number;
  /** 保留中のツルハシの振り。正解で積まれ、結果発表で消化される */
  pendingSwings: number;
  /** 最後に標本鉱物を手に入れてから割り当てたブロックの数（天井までの数え） */
  sinceSpecimen: number;
  /** 熱ゲージ（0〜HEAT_MAX）。正解で増え、不正解では増えないだけで減らない */
  heat: number;
  /** 確変の残り問題数。0 で確変の連チャン数（feverChain）が残っていれば継続抽選待ち */
  feverLeft: number;
  /** 確変の連チャン数。0 なら通常時 */
  feverChain: number;
  /** 1振りで出る資源の数の下限。増産所の強化で上がる */
  amountFloor: number;
  /** ツルハシの段（0：石・1：鉄・2：鋼・3：金剛）。段が上がると掘れる鉱石が増える */
  pickaxe: number;
  /** 建てた施設 */
  facilities: FacilityId[];
  /** 増産所の段。1段ごとに下限が上がる */
  refinery: number;
  /**
   * 一度でも掘り当てた資源。在庫の数では判定しない（+0 を引いても
   * 「手に入れた」ことにはなり、次から「〇〇を手に入れた！」を出さない）
   */
  discovered: ResourceId[];
  /** 資源鉱石の在庫（経済は保留。いまは貯めるだけ） */
  resources: Record<ResourceId, number>;
  /** 標本鉱物の所持数（id → 個数） */
  specimens: Record<string, number>;
  /** 開放した自動採掘場（ドリル）の枠の数（0〜10）。lib/drills.ts */
  drillSlots: number;
  /** 枠ごとのドリルのLv（0：未建設〜10）。長さは常に DRILL_SLOTS */
  drills: number[];
  /** 枠ごとに置いたドリルの種類（鉄・銅・銀・金ドリル）。建てたときに決まる。長さは常に DRILL_SLOTS。未設定は鉄 */
  drillKinds: DrillKind[];
  /** ドリルの稼働を数え始めた時刻（ms）。回収のたびに進める。0：まだ動かしていない */
  drillsAt: number;
  /** 施設・経済を一時停止した時刻（ms）。0：停止していない */
  drillsPausedAt: number;
  /** 前に間違えた語（「取り返せ」）。正解すると外れる。古いものから捨てる（REVENGE_LIMIT） */
  revenge: string[];
  /**
   * その語で逃したもの（語の id → 逃したもの）。次に正解したとき、そのブロックの中身と比べて
   * いいほうが手に入る（peekAt）。記録の無い語（以前の保存値など）は、ふつうのブロックだけ
   */
  revengeFinds: Record<string, LostFind>;
}

/** 「取り返せ」の語で逃したもの。標本の種は、取り返した時点の解放状況と所持で決める */
export type LostFind =
  | { kind: "resource"; ore: ResourceId; amount: number; tier: PayoutTierId }
  | { kind: "specimen" };

/** 「取り返せ」を覚えておく語数の上限 */
export const REVENGE_LIMIT = 300;

export type Find =
  /** isNew：その資源を初めて手に入れた */
  | {
      kind: "resource";
      ore: ResourceOre;
      amount: number;
      tier: PayoutTierId;
      isNew: boolean;
      /**
       * 逆転（後半昇格）の演出で、いったん止まりかけて見せる3桁の数。無ければ逆転しない。
       * 数え上げがこの数で止まりかけ、「!?」のあと本当の数（amount）へ跳ね上がる。
       */
      fakeAmount?: number;
    }
  | { kind: "specimen"; specimen: Specimen; isNew: boolean };

/**
 * 1問ぶんの採掘結果。正解なら掘り当てたもの、不正解・無回答なら
 * 「逃したもの」（そのブロックに埋まっていた中身。手には入らない）。
 */
export interface DigResult {
  find: Find;
  missed: boolean;
}

export function emptyResources(): Record<ResourceId, number> {
  return { coal: 0, iron: 0, copper: 0, silver: 0, gold: 0 };
}

export function createMiningState(seed: number = randomSeed()): MiningState {
  return {
    amountVersion: AMOUNT_VERSION,
    seed,
    depth: 0,
    pendingSwings: 0,
    sinceSpecimen: 0,
    heat: 0,
    feverLeft: 0,
    feverChain: 0,
    amountFloor: 0,
    pickaxe: 0,
    facilities: [],
    refinery: 0,
    discovered: [],
    resources: emptyResources(),
    specimens: {},
    drillSlots: 0,
    drills: Array.from({ length: 10 }, () => 0),
    drillKinds: Array.from({ length: 10 }, (): DrillKind => "iron"),
    drillsAt: 0,
    drillsPausedAt: 0,
    revenge: [],
    revengeFinds: {},
  };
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
  // 古い版（幅 0〜1000・0〜999,999 のころ）の在庫と下限は今の単位へ掛け直す。
  // 戻り値には今の版を付けるので、もう一度読み込んでも二重には掛からない
  const scale = migrationFactor(nonNegInt(r.amountVersion));
  const resources = emptyResources();
  for (const ore of RESOURCE_ORES) {
    resources[ore.id] =
      Math.round(nonNegInt((r.resources as Record<string, unknown> | undefined)?.[ore.id]) * scale);
  }
  const specimens: Record<string, number> = {};
  const saved = r.specimens as Record<string, unknown> | undefined;
  SPECIMENS.forEach((sp, i) => {
    const count = nonNegInt(saved?.[sp.id]) + nonNegInt(saved?.[LEGACY_SPECIMEN_IDS[i]]);
    if (count > 0) specimens[sp.id] = count;
  });
  const revenge = Array.isArray(r.revenge)
    ? [...new Set((r.revenge as unknown[]).filter((k): k is string => typeof k === "string"))].slice(
        -REVENGE_LIMIT,
      )
    : [];
  return {
    amountVersion: Math.max(AMOUNT_VERSION, nonNegInt(r.amountVersion)),
    seed: Math.floor(seed),
    depth: nonNegInt(r.depth),
    pendingSwings: nonNegInt(r.pendingSwings),
    sinceSpecimen: nonNegInt(r.sinceSpecimen),
    heat: Math.min(HEAT_MAX - 1, nonNegInt(r.heat)),
    feverLeft: nonNegInt(r.feverLeft),
    feverChain: nonNegInt(r.feverChain),
    amountFloor:
      nonNegInt(r.amountVersion) >= 4
        ? clampFloor(nonNegInt(r.amountFloor))
        : Math.min(AMOUNT_FLOOR_MAX, Math.round(nonNegInt(r.amountFloor) * scale * FLOOR_STEP_RATIO_V4)),
    pickaxe: Math.min(PICKAXE_MAX, nonNegInt(r.pickaxe)),
    facilities: FACILITY_IDS.filter(
      (id) => Array.isArray(r.facilities) && (r.facilities as unknown[]).includes(id),
    ),
    refinery: nonNegInt(r.refinery),
    // 発見の記録が無い古い保存値は、在庫があるものを発見済みとみなす
    discovered: RESOURCE_ORES.filter(
      (ore) =>
        resources[ore.id] > 0 ||
        (Array.isArray(r.discovered) && (r.discovered as unknown[]).includes(ore.id)),
    ).map((ore) => ore.id),
    resources,
    specimens,
    drillSlots: Math.min(10, nonNegInt(r.drillSlots)),
    drills: Array.from({ length: 10 }, (_, i) =>
      Math.min(10, nonNegInt(Array.isArray(r.drills) ? (r.drills as unknown[])[i] : 0)),
    ),
    // 種類が無い古い保存値（混ぜて掘っていたころ）は鉄ドリルにする
    drillKinds: Array.from({ length: 10 }, (_, i): DrillKind => {
      const kind = Array.isArray(r.drillKinds) ? (r.drillKinds as unknown[])[i] : undefined;
      return DRILL_KINDS.includes(kind as DrillKind) ? (kind as DrillKind) : "iron";
    }),
    drillsAt: nonNegInt(r.drillsAt),
    drillsPausedAt: nonNegInt(r.drillsPausedAt),
    revenge,
    revengeFinds: normalizeLostFinds(r.revengeFinds, revenge, scale),
  };
}

/** 保存値の「逃したもの」を検証する。「取り返せ」に積まれていない語・壊れた値は捨てる */
function normalizeLostFinds(raw: unknown, revenge: string[], scale: number): Record<string, LostFind> {
  if (!raw || typeof raw !== "object") return {};
  const byKey = new Map(Object.entries(raw as Record<string, unknown>));
  const entries = revenge.flatMap((key): [string, LostFind][] => {
    const lost = byKey.get(key) as Partial<Extract<LostFind, { kind: "resource" }>> | { kind: "specimen" } | null | undefined;
    if (!lost || typeof lost !== "object") return [];
    if (lost.kind === "specimen") return [[key, { kind: "specimen" }]];
    const ore = RESOURCE_ORES.find((o) => o.id === lost.ore);
    const tier = PAYOUT_TIERS.find((t) => t.id === lost.tier);
    const amount = Math.min(AMOUNT_MAX, Math.round(nonNegInt(lost.amount) * scale));
    if (!ore || !tier || amount <= 0) return [];
    return [[key, { kind: "resource", ore: ore.id, amount, tier: tier.id }]];
  });
  return Object.fromEntries(entries);
}

/** 掘り損ねたものを「取り返せ」の記録にする */
export function lostFindOf(find: Find): LostFind {
  return find.kind === "specimen"
    ? { kind: "specimen" }
    : { kind: "resource", ore: find.ore.id, amount: find.amount, tier: find.tier };
}

/** その語で前に逃したもの。無ければ null */
export function lostFindFor(state: MiningState, key: string): LostFind | null {
  return state.revengeFinds[key] ?? null;
}

/** 比べるための大きさ。標本がいちばん上、資源は数 × 価値の倍率 */
function lostWorth(lost: LostFind): number {
  if (lost.kind === "specimen") return Infinity;
  return lost.amount * (RESOURCE_ORES.find((ore) => ore.id === lost.ore)?.value ?? 1);
}

/** 石板の「取り返せ」の札に添える中身。目を引かないもの（安い鉱石の3桁）は添えない */
export function lostFindLabel(lost: LostFind | null): string | undefined {
  if (!lost) return undefined;
  if (lost.kind === "specimen") return "宝石";
  const ore = RESOURCE_ORES.find((o) => o.id === lost.ore);
  if (!ore || (lost.tier === "small" && ore.rarity < 3)) return undefined;
  return `${ore.name} ${lost.amount.toLocaleString("en-US")}`;
}

/**
 * 間違えた語を「取り返せ」に積む。lost は逃したもの。続けて外したときは、いいほうを残す
 * （外すほど減ることは無いが、足し合わせもしない）。
 */
export function markRevenge(
  state: MiningState,
  key: string,
  lost: LostFind | null = null,
): MiningState {
  const revenge = state.revenge.includes(key)
    ? state.revenge
    : [...state.revenge, key].slice(-REVENGE_LIMIT);
  const kept = lostFindFor(state, key);
  const best = lost && (!kept || lostWorth(lost) > lostWorth(kept)) ? lost : kept;
  if (revenge === state.revenge && best === kept) return state;
  const finds = best ? { ...state.revengeFinds, [key]: best } : state.revengeFinds;
  // 上限で捨てた語の記録も一緒に捨てる
  const alive = new Set(revenge);
  const revengeFinds = Object.fromEntries(Object.entries(finds).filter(([k]) => alive.has(k)));
  return { ...state, revenge, revengeFinds };
}

/** 正解した語を「取り返せ」から外す */
export function clearRevenge(state: MiningState, key: string): MiningState {
  if (!state.revenge.includes(key)) return state;
  const revengeFinds = { ...state.revengeFinds };
  delete revengeFinds[key];
  return { ...state, revenge: state.revenge.filter((k) => k !== key), revengeFinds };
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
  /** amountRoll：数の抽選値 [0,1)。下限（amountFloor）と合わせて数になる */
  | { kind: "resource"; ore: ResourceOre; amountRoll: number }
  /** 標本の当たり。どの種かは掘った時点の解放状況と所持で決まる（roll は先に固定） */
  | { kind: "specimen"; roll: number };

/**
 * その深さのブロックの中身。答え方に依らず、シードと深さ（と苦手ボーナスの有無・ツルハシ）だけで決まる。
 * 資源鉱石はツルハシで掘れる鉱石の中だけから、出やすさの重みで抽選する。
 * 深さは問題が出た瞬間に割り当てる（スロットのレバーオン）ので、抽選はそこで済んでいる。
 */
export function blockAt(
  seed: number,
  depth: number,
  weak = false,
  bonus: BlockBonus = {},
  pickaxe: number = PICKAXE_MAX,
): Block {
  const specimenRate =
    SPECIMEN_RATE *
    (weak ? WEAK_SPECIMEN_MULTIPLIER : 1) *
    (bonus.fever ? FEVER_SPECIMEN_MULTIPLIER : 1);
  if (bonus.ceiling || hash01(seed, depth, 0) < specimenRate) {
    return { kind: "specimen", roll: hash01(seed, depth, 1) };
  }
  const ores = minableOres(pickaxe);
  const total = ores.reduce((sum, ore) => sum + ore.weight, 0);
  let r = hash01(seed, depth, 2) * total;
  let ore = ores[0];
  for (const candidate of ores) {
    r -= candidate.weight;
    if (r < 0) {
      ore = candidate;
      break;
    }
  }
  return { kind: "resource", ore, amountRoll: boostRoll(seed, depth, weak) };
}

/**
 * 予告（スロットのリール回転中の予告）。問題が出た瞬間に割り当てたブロックの中身から決まり、
 * 答えている間その設問の石板に出す。大当たり以上（大当たり・特大）の信頼度：
 *   - crack（ヒビ）30%・glow（光る）60%・gold（金色）90%（いずれもガセあり）
 *   - rainbow（虹色）：確定（MAX または標本）
 */
export type Omen = "none" | "crack" | "glow" | "gold" | "rainbow";

/** 大当たり・特大のブロックに出す予告の振り分け（残りは予告なし） */
export const OMEN_ON_HIT: Record<"crack" | "glow" | "gold", number> = {
  crack: 0.25,
  glow: 0.3,
  gold: 0.35,
};

/** 予告ごとの、大当たり以上の信頼度 */
export const OMEN_RELIABILITY: Record<"crack" | "glow" | "gold", number> = {
  crack: 0.3,
  glow: 0.6,
  gold: 0.9,
};

/** 配当表で大当たり・特大に当たる確率（MAX は虹色で別に出すので含めない） */
const HIT_CHANCE = PAYOUT_TIERS.filter((t) => t.id === "big" || t.id === "huge").reduce(
  (sum, t) => sum + t.chance,
  0,
);

/**
 * 外れのブロックに同じ予告を出す確率（ガセ）。信頼度が OMEN_RELIABILITY に
 * 合うよう逆算する：r = h·a / (h·a + (1−h)·g) → g = h·a·(1−r) / (r·(1−h))
 */
export const OMEN_ON_MISS: Record<"crack" | "glow" | "gold", number> = {
  crack: gaseRate("crack"),
  glow: gaseRate("glow"),
  gold: gaseRate("gold"),
};

function gaseRate(omen: "crack" | "glow" | "gold"): number {
  const h = HIT_CHANCE;
  const a = OMEN_ON_HIT[omen];
  const r = OMEN_RELIABILITY[omen];
  return (h * a * (1 - r)) / (r * (1 - h));
}

function pickOmen(roll: number, table: Record<"crack" | "glow" | "gold", number>): Omen {
  let rest = roll;
  for (const omen of ["gold", "glow", "crack"] as const) {
    if (rest < table[omen]) return omen;
    rest -= table[omen];
  }
  return "none";
}

/**
 * そのブロックの予告。中身（blockAt）とシード・深さだけで決まる（答え方では変わらない）。
 * 信頼度は苦手の上乗せが無いときの値で合わせてある。
 */
export function omenAt(
  seed: number,
  depth: number,
  weak = false,
  bonus: BlockBonus = {},
  pickaxe: number = PICKAXE_MAX,
): Omen {
  const block = blockAt(seed, depth, weak, bonus, pickaxe);
  return omenOf(seed, depth, block.kind === "specimen" ? "specimen" : payoutOf(block.amountRoll).tier.id);
}

/** 手に入るものの段（標本は別枠）から予告を決める */
function omenOf(seed: number, depth: number, prize: PayoutTierId | "specimen"): Omen {
  if (prize === "specimen" || prize === "max") return "rainbow";
  const roll = hash01(seed, depth, 7);
  return pickOmen(roll, prize === "big" || prize === "huge" ? OMEN_ON_HIT : OMEN_ON_MISS);
}

/**
 * ステップアップ予告の1段。問題が出てから atMs ミリ秒後に、予告が omen に上がる。
 */
export type OmenStep = { omen: Exclude<Omen, "none">; atMs: number };

/** ステップアップで上がっていく段（虹色は別扱い：最後に1段飛ばしで出る） */
const OMEN_LADDER = ["crack", "glow", "gold"] as const;
/** 1段上がるまでの間（ミリ秒）。打っている間に2〜3段ぶん見える長さにする */
export const OMEN_STEP_MS = { min: 1100, spread: 700 } as const;
/** 虹色へ飛ぶ前のため（ミリ秒）。ふつうの段より少し長く間を置く */
export const OMEN_RAINBOW_MS = { min: 1600, spread: 800 } as const;

/**
 * ステップアップ予告：答えている間に予告が時間とともに段階的に上がっていく
 * （なし → ヒビ → 光る → 金色）。止まる段（最後の要素）は final（omenAt の結果）そのもので、
 * 信頼度（OMEN_RELIABILITY）は変わらない。何段目から始まり何秒ごとに上がるかは
 * シードと深さだけで決まる（答え方では変わらない）。
 *   - 始まり：ヒビから 60%・光るから 30%・止まる段から 10%（止まる段より上からは始めない）
 *   - 間：1段ごとに 1.1〜1.8 秒
 *   - 虹色（確定）：ヒビか光るまで上がったあと、金色を飛ばして虹色へ跳ぶ
 * 予告なし（none）なら空。最初の段は問題が出た瞬間（atMs = 0）に出る。
 */
export function omenSteps(seed: number, depth: number, final: Omen): OmenStep[] {
  if (final === "none") return [];
  const ladderTop = final === "rainbow" ? 2 : OMEN_LADDER.indexOf(final) + 1;
  const h = hash01(seed, depth, 23);
  const start = h < 0.6 ? 1 : h < 0.9 ? Math.min(2, ladderTop) : ladderTop;
  const steps: OmenStep[] = [];
  let at = 0;
  for (let stage = start; stage <= ladderTop; stage += 1) {
    if (steps.length > 0) {
      at += OMEN_STEP_MS.min + Math.round(hash01(seed, depth, 29 + stage) * OMEN_STEP_MS.spread);
    }
    steps.push({ omen: OMEN_LADDER[stage - 1], atMs: at });
  }
  if (final === "rainbow") {
    at += OMEN_RAINBOW_MS.min + Math.round(hash01(seed, depth, 37) * OMEN_RAINBOW_MS.spread);
    steps.push({ omen: "rainbow", atMs: at });
  }
  return steps;
}

/** そのブロックのステップアップ予告（omenAt の結果で止まる） */
export function omenStepsAt(
  seed: number,
  depth: number,
  weak = false,
  bonus: BlockBonus = {},
  pickaxe: number = PICKAXE_MAX,
): OmenStep[] {
  return omenSteps(seed, depth, omenAt(seed, depth, weak, bonus, pickaxe));
}

/**
 * 逆転（後半昇格）の演出に回す割合。段ごと。数え上げが3桁でいったん止まりかけて、
 * 「!?」のあと本当の段へ跳ね上がる。「ふつうだと思った」ところから当たるので、
 * 予告どおりに当たるより驚きが大きい（予測と結果のずれを作る）。
 * 普通（3桁）は跳ね上がる先が無いので逆転しない。中身はそのままで、見せ方だけが変わる。
 */
export const REVERSAL_CHANCE: Record<PayoutTierId, number> = {
  small: 0,
  mid: 0.15,
  big: 0.35,
  huge: 0.35,
  max: 0.35,
};

/**
 * そのブロックを逆転で見せるときの、止まりかける3桁の数（下限込み）。逆転しないなら null。
 * シードと深さだけで決まる（問題が出た瞬間の抽選で済んでいて、答え方では変わらない）。
 */
export function reversalAt(
  seed: number,
  depth: number,
  tier: PayoutTierId,
  amountFloor: number,
): number | null {
  if (hash01(seed, depth, 17) >= REVERSAL_CHANCE[tier]) return null;
  // 普通の段（3桁）の数を、同じ下限の縮め方で作る（ふだんの3桁と見分けが付かないように）
  const fakeRoll = hash01(seed, depth, 19) * PAYOUT_TIERS[0].chance;
  return rollAmount(fakeRoll, amountFloor);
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
  const block = blockAt(state.seed, state.depth, false, {}, state.pickaxe);
  const next: MiningState = {
    ...state,
    depth: state.depth + 1,
    pendingSwings: state.pendingSwings - 1,
  };
  if (block.kind === "resource") {
    const had = state.resources[block.ore.id];
    const amount = rollAmount(block.amountRoll, state.amountFloor);
    const isNew = !state.discovered.includes(block.ore.id);
    next.resources = { ...state.resources, [block.ore.id]: had + amount };
    if (isNew) next.discovered = [...state.discovered, block.ore.id];
    return {
      state: next,
      find: {
        kind: "resource",
        ore: block.ore,
        amount,
        tier: payoutOf(block.amountRoll).tier.id,
        isNew,
      },
    };
  }
  const specimen = resolveSpecimen(block.roll, retained, state.specimens);
  const had = state.specimens[specimen.id] ?? 0;
  next.specimens = { ...state.specimens, [specimen.id]: had + 1 };
  next.sinceSpecimen = 0;
  return { state: next, find: { kind: "specimen", specimen, isNew: had === 0 } };
}

/**
 * 問題が出た瞬間に、その問題で掘るブロック（深さ）を割り当てる。
 * 正解・不正解に関わらず深さは1つ進む（外したブロックは埋まったまま失われる）。
 * 天井の数えもここで1つ進み、届いていれば bonus.ceiling（標本確定）が付く。
 */
export function reserveDepth(
  state: MiningState,
  /** 天井・確変を使うか（設定でオフにできる。lib/pachinkoSettings.ts） */
  features: { ceiling?: boolean; fever?: boolean } = {},
): {
  state: MiningState;
  depth: number;
  bonus: BlockBonus;
  /** 確変の継続抽選があったときの結果 */
  feverEvent: FeverEvent | null;
} {
  const depth = state.depth;
  const since = state.sinceSpecimen + 1;
  const next: MiningState = { ...state, depth: depth + 1, sinceSpecimen: since };
  const bonus: BlockBonus = {};
  if (features.ceiling !== false && since >= CEILING_SWINGS) bonus.ceiling = true;

  // 確変を切ったら、途中の確変も終わらせる（上乗せも出来事も出さない）
  if (features.fever === false) {
    next.feverLeft = 0;
    next.feverChain = 0;
    return { state: next, depth, bonus, feverEvent: null };
  }

  // 確変の10問を使い切っていたら、次の問題が出た瞬間に継続抽選
  let feverEvent: FeverEvent | null = null;
  if (next.feverChain > 0 && next.feverLeft === 0) {
    if (hash01(state.seed, depth, 13) < FEVER_CONTINUE_CHANCE) {
      next.feverLeft = FEVER_LENGTH;
      next.feverChain += 1;
      feverEvent = "continue";
    } else {
      next.feverChain = 0;
      feverEvent = "end";
    }
  }
  if (next.feverLeft > 0) {
    next.feverLeft -= 1;
    bonus.fever = true;
  }
  return { state: next, depth, bonus, feverEvent };
}

/** 確変中か（継続抽選待ちを含む） */
export function inFever(state: MiningState): boolean {
  return state.feverChain > 0;
}

/**
 * 正解1問ぶんの熱を足す。満タンになるか MAX を引いたら確変の突入抽選に入る
 * （満タンのゲージは0から次の周へ。不正解では呼ばない＝増えないだけで減らない）。
 * 抽選は掘ったブロックの深さで決まる。確変中に当選すれば10問ぶん延びる。
 */
export function gainHeat(
  state: MiningState,
  depth: number,
  find: Find,
): { state: MiningState; feverEvent: FeverEvent | null } {
  let heat = state.heat + 1;
  let lottery = false;
  if (heat >= HEAT_MAX) {
    heat = 0;
    lottery = true;
  }
  if (find.kind === "resource" && find.tier === "max") lottery = true;
  const next: MiningState = { ...state, heat };
  if (!lottery) return { state: next, feverEvent: null };
  if (hash01(state.seed, depth, 11) < FEVER_ENTRY_CHANCE) {
    next.feverLeft += FEVER_LENGTH;
    next.feverChain = Math.max(1, next.feverChain);
    return { state: next, feverEvent: "enter" };
  }
  return { state: next, feverEvent: "miss" };
}

/** 下限（強化ぶん＋確変中の上乗せ） */
function floorFor(state: MiningState, bonus: BlockBonus): number {
  return clampFloor(state.amountFloor + (bonus.fever ? FEVER_FLOOR_BONUS : 0));
}

/** 天井まであと何振りか（0 なら次のブロックで標本が確定する） */
export function swingsToCeiling(state: MiningState): number {
  return Math.max(0, CEILING_SWINGS - state.sinceSpecimen);
}

/**
 * そのブロックの中身を、手に入れずに見る（不正解のときの「逃したもの」）。
 * lost（その語で前に逃したもの）があれば、ブロックの中身と比べていいほうになる。
 * いいほう1つだけなので、2回とも正解したとき（両方とも手に入る）を上回ることは無い
 * ＝わざと間違えても得をしない。
 */
export function peekAt(
  state: MiningState,
  depth: number,
  retained: number,
  weak = false,
  lost: LostFind | null = null,
  bonus: BlockBonus = {},
): Find {
  const own = ownFind(state, depth, retained, weak, bonus);
  if (!lost || lostWorth(lost) <= lostWorth(lostFindOf(own))) return own;
  if (lost.kind === "specimen") {
    return specimenFind(state, hash01(state.seed, depth, 1), retained);
  }
  const ore = RESOURCE_ORES.find((o) => o.id === lost.ore) as ResourceOre;
  return {
    kind: "resource",
    ore,
    amount: lost.amount,
    tier: lost.tier,
    isNew: !state.discovered.includes(ore.id),
  };
}

function specimenFind(state: MiningState, roll: number, retained: number): Find {
  const specimen = resolveSpecimen(roll, retained, state.specimens);
  return { kind: "specimen", specimen, isNew: !state.specimens[specimen.id] };
}

/** そのブロックに埋まっているもの（前に逃したものとは比べない） */
function ownFind(
  state: MiningState,
  depth: number,
  retained: number,
  weak: boolean,
  bonus: BlockBonus,
): Find {
  const block = blockAt(state.seed, depth, weak, bonus, state.pickaxe);
  if (block.kind === "resource") {
    const floor = floorFor(state, bonus);
    const tier = payoutOf(block.amountRoll).tier.id;
    const fakeAmount = reversalAt(state.seed, depth, tier, floor);
    return {
      kind: "resource",
      ore: block.ore,
      amount: rollAmount(block.amountRoll, floor),
      tier,
      isNew: !state.discovered.includes(block.ore.id),
      ...(fakeAmount === null ? {} : { fakeAmount }),
    };
  }
  return specimenFind(state, block.roll, retained);
}

/** 割り当て済みのブロックを掘って手に入れる（正解のとき） */
export function digAt(
  state: MiningState,
  depth: number,
  retained: number,
  weak = false,
  lost: LostFind | null = null,
  bonus: BlockBonus = {},
): { state: MiningState; find: Find } {
  const find = peekAt(state, depth, retained, weak, lost, bonus);
  const next: MiningState = { ...state };
  if (find.kind === "resource") {
    next.resources = {
      ...state.resources,
      [find.ore.id]: state.resources[find.ore.id] + find.amount,
    };
    if (find.isNew) next.discovered = [...state.discovered, find.ore.id];
  } else {
    next.specimens = {
      ...state.specimens,
      [find.specimen.id]: (state.specimens[find.specimen.id] ?? 0) + 1,
    };
    // 標本を手に入れたら天井の数えは0から
    next.sinceSpecimen = 0;
  }
  return { state: next, find };
}

/** ツルハシを通した予告（そのツルハシで出るブロックの中身から決まる） */
export function omenFor(
  state: MiningState,
  depth: number,
  weak = false,
  lost: LostFind | null = null,
  bonus: BlockBonus = {},
): Omen {
  // 段だけを見る（標本の種は予告に関わらないので、定着語数は渡さない）
  const find = peekAt(state, depth, 0, weak, lost, bonus);
  return omenOf(state.seed, depth, find.kind === "specimen" ? "specimen" : find.tier);
}

/** ツルハシを通したステップアップ予告（omenFor の結果で止まる） */
export function omenStepsFor(
  state: MiningState,
  depth: number,
  weak = false,
  lost: LostFind | null = null,
  bonus: BlockBonus = {},
): OmenStep[] {
  return omenSteps(state.seed, depth, omenFor(state, depth, weak, lost, bonus));
}

/** 図鑑の完成度（持っている種の数） */
export function countCollected(state: MiningState): number {
  return SPECIMENS.filter((sp) => (state.specimens[sp.id] ?? 0) > 0).length;
}
