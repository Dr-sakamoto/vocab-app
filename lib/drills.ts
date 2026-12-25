/**
 * 自動採掘場（ドリル）。放っておいても鉱石が貯まる施設で、石炭を燃料に動く。
 *
 * - ドリルは種類別：鉄ドリル・銅ドリル・銀ドリル・金ドリル。空いた枠にどれを置くかを建てるときに選び、
 *   置いたら替わらない（1台が掘るのは1種類）。
 *   種類ごとの産出の個数は、価値（value）の合計がどの種類でも同じになるように決める
 *   （以前の「鉄55・銅31・銀11・金3.6 を混ぜて 120個」と同じ価値。安い鉱石ほど多く出る）
 * - 枠は10・各Lvは10段階（有限）。枠の開放（土地代）は金、建設・強化は建材（鉄・銅）
 * - 稼働は石炭を食う。石炭は手掘りでしか手に入らず、ドリルは石炭を産まない
 *   （標本鉱物も産まない。図鑑は学習に縛る）。石炭が尽きたら止まるだけ（罰は無い）
 * - 回収は手動。たまる時間は MAX_HOURS まで（毎日開く理由にする）
 * - 建設・強化の n 段目（全ドリルのLv合計。1〜100）は、定着語数が 10×n に届くまで進めない。
 *   鉱石の費用でペースを作り、しきい値で「100段＝定着1,000語（マスター）」の対応を保証する
 * - 一時停止（施設・経済オフ）の間は時間が進まない。戻すと続きから
 * - 時計はクライアントのもの。巻き戻しは0時間、先送りは MAX_HOURS で頭打ち
 *
 * 費用・産出・燃料は AMOUNT_SCALE（lib/mining.ts）を掛けて書く。
 * 数字は実際の利用で調整する（docs/MINING_ROADMAP.md）。
 */
import { Cost, canAfford } from "./mineEconomy";
import { AMOUNT_SCALE, DRILL_KINDS, DrillKind, MiningState, RESOURCE_ORES, ResourceId } from "./mining";

export { DRILL_KINDS };
export type { DrillKind };

export const DRILL_SLOTS = 10;
export const DRILL_LEVEL_MAX = 10;
export const DRILL_STEPS = DRILL_SLOTS * DRILL_LEVEL_MAX;
/** n 段目に要る定着語数の係数（n 段目＝定着 10×n 語） */
export const DRILL_RETAINED_PER_STEP = 10;
/**
 * 1Lvあたり1時間の産出の基準（混ぜて掘っていたころの個数の合計）。毎日回収しても、価値が手掘りの
 * 2〜3割に収まるように決める（以前の 15 では、1年後に手掘りの約2.2倍になり、解く意味が薄れていた）
 */
export const DRILL_YIELD_PER_LEVEL_HOUR = 1.25 * AMOUNT_SCALE;
/** 1Lvあたり1時間の石炭（産出を減らしたのに合わせて以前の半分） */
export const DRILL_FUEL_PER_LEVEL_HOUR = AMOUNT_SCALE;
/** 回収できる時間の上限 */
export const DRILL_MAX_HOURS = 8;

const HOUR_MS = 3_600_000;

/** 混ぜて掘っていたころの内訳（鉄・銅・銀・金）。種類ごとの産出を決める基準にだけ使う */
export const DRILL_SHARES: { id: DrillKind; share: number }[] = (() => {
  const raw: [DrillKind, number][] = [
    ["iron", 55],
    ["copper", 31],
    ["silver", 11],
    ["gold", 3.6],
  ];
  const total = raw.reduce((sum, [, n]) => sum + n, 0);
  return raw.map(([id, n]) => ({ id, share: n / total }));
})();

function valueOf(id: ResourceId): number {
  return RESOURCE_ORES.find((ore) => ore.id === id)?.value ?? 1;
}

/**
 * 種類ごとの、1Lvあたり1時間の産出（個数）。どの種類も価値の合計は同じで、
 * 混ぜて掘っていたころの1時間ぶんの価値に合わせる（鉄 約42・銅 約17・銀 約4・金 約0.8）
 */
export const DRILL_YIELD_BY_KIND: Record<DrillKind, number> = (() => {
  const mixedValue = DRILL_SHARES.reduce((sum, { id, share }) => sum + share * valueOf(id), 0);
  const perHourValue = DRILL_YIELD_PER_LEVEL_HOUR * mixedValue;
  return Object.fromEntries(DRILL_KINDS.map((id) => [id, perHourValue / valueOf(id)])) as Record<
    DrillKind,
    number
  >;
})();

/** n 段目（1〜100）の建設・強化費。1段ごとに 3% ずつ上がる（以前の2倍） */
export function drillStepCost(n: number): Cost {
  const factor = 1.03 ** Math.max(0, n - 1);
  return {
    iron: Math.round((1_200 * AMOUNT_SCALE * factor) / 10) * 10,
    copper: Math.round((480 * AMOUNT_SCALE * factor) / 10) * 10,
  };
}

/** k 枠目（1〜10）の土地代（金） */
export function drillLandCost(k: number): Cost {
  return { gold: Math.round((400 * AMOUNT_SCALE * 1.45 ** Math.max(0, k - 1)) / 10) * 10 };
}

/** n 段目に要る定着語数 */
export function drillRetainedRequired(n: number): number {
  return DRILL_RETAINED_PER_STEP * n;
}

/** 全ドリルのLv合計（＝進んだ段数） */
export function drillTotalLevel(state: MiningState): number {
  return state.drills.reduce((sum, lv) => sum + lv, 0);
}

function pay(state: MiningState, cost: Cost): MiningState | null {
  if (!canAfford(state.resources, cost)) return null;
  const resources = { ...state.resources };
  for (const [id, n] of Object.entries(cost) as [ResourceId, number][]) resources[id] -= n;
  return { ...state, resources };
}

/** 次の枠を開放する（金）。全部開いている・足りなければ null */
export function openDrillSlot(state: MiningState): MiningState | null {
  if (state.drillSlots >= DRILL_SLOTS) return null;
  const paid = pay(state, drillLandCost(state.drillSlots + 1));
  return paid && { ...paid, drillSlots: state.drillSlots + 1 };
}

/** 次に進められる段（1〜100）。100段なら null */
export function nextDrillStep(state: MiningState): number | null {
  const n = drillTotalLevel(state) + 1;
  return n > DRILL_STEPS ? null : n;
}

export type DrillBlock = "ok" | "slot" | "max" | "retained" | "cost";

/** 枠 slot のドリルを1段進められるか。進められないならその理由 */
export function drillBlockedBy(state: MiningState, slot: number, retained: number): DrillBlock {
  if (slot < 0 || slot >= state.drillSlots) return "slot";
  const n = nextDrillStep(state);
  if (n === null || state.drills[slot] >= DRILL_LEVEL_MAX) return "max";
  if (retained < drillRetainedRequired(n)) return "retained";
  if (!canAfford(state.resources, drillStepCost(n))) return "cost";
  return "ok";
}

/** 停止していれば停止した時刻、動いていれば now で数えた、数え始めからの経過 */
function elapsedMs(state: MiningState, now: number): number {
  if (state.drillsAt <= 0) return 0;
  const end = state.drillsPausedAt > 0 ? state.drillsPausedAt : now;
  return Math.max(0, end - state.drillsAt);
}

export interface DrillReport {
  /** たまっている時間（上限あり） */
  hours: number;
  /** 動かすのに要る石炭 */
  fuelNeed: number;
  /** 石炭が足りて動く割合（0〜1）。足りなければ動く時間が縮む */
  runRatio: number;
  /** 回収できる鉱石 */
  yields: Partial<Record<ResourceId, number>>;
  /** 回収で使う石炭 */
  fuelUsed: number;
}

/** いま回収すると何が起きるか */
export function drillReport(state: MiningState, now: number): DrillReport {
  const level = drillTotalLevel(state);
  const hours = Math.min(DRILL_MAX_HOURS, elapsedMs(state, now) / HOUR_MS);
  const fuelNeed = Math.ceil(level * DRILL_FUEL_PER_LEVEL_HOUR * hours);
  const runRatio = fuelNeed <= 0 ? 0 : Math.min(1, state.resources.coal / fuelNeed);
  const raw: Partial<Record<ResourceId, number>> = {};
  state.drills.forEach((lv, slot) => {
    if (lv <= 0) return;
    const kind = state.drillKinds[slot] ?? "iron";
    raw[kind] = (raw[kind] ?? 0) + lv * DRILL_YIELD_BY_KIND[kind] * hours * runRatio;
  });
  const yields: Partial<Record<ResourceId, number>> = {};
  for (const [id, n] of Object.entries(raw) as [ResourceId, number][]) {
    const amount = Math.floor(n);
    if (amount > 0) yields[id] = amount;
  }
  return { hours, fuelNeed, runRatio, yields, fuelUsed: Math.min(state.resources.coal, Math.ceil(fuelNeed * runRatio)) };
}

/** 鉱石を回収して、数え直す。停止中は何もしない */
export function collectDrills(state: MiningState, now: number): MiningState {
  if (state.drillsAt <= 0 || state.drillsPausedAt > 0) return state;
  const report = drillReport(state, now);
  const resources = { ...state.resources };
  resources.coal -= report.fuelUsed;
  for (const [id, n] of Object.entries(report.yields) as [ResourceId, number][]) resources[id] += n;
  return { ...state, resources, drillsAt: now };
}

/**
 * 枠 slot のドリルを1段進める（建設も強化も同じ）。回収してから進める。進められなければ null。
 * 空いた枠に建てるときは kind（どのドリルを置くか）を使う。建っているドリルの種類は替わらない
 */
export function upgradeDrill(
  state: MiningState,
  slot: number,
  retained: number,
  now: number,
  kind: DrillKind = "iron",
): MiningState | null {
  if (!DRILL_KINDS.includes(kind)) return null;
  const collected = collectDrills(state, now);
  if (drillBlockedBy(collected, slot, retained) !== "ok") return null;
  const n = nextDrillStep(collected) as number;
  const paid = pay(collected, drillStepCost(n)) as MiningState;
  const drills = [...paid.drills];
  const drillKinds = [...paid.drillKinds];
  if (drills[slot] === 0) drillKinds[slot] = kind;
  drills[slot] += 1;
  // 最初の1台を建てた時点から数え始める
  return { ...paid, drills, drillKinds, drillsAt: paid.drillsAt > 0 ? paid.drillsAt : now };
}

/** 一時停止（施設・経済オフ）。ここまでの経過は残す */
export function pauseDrills(state: MiningState, now: number): MiningState {
  if (state.drillsPausedAt > 0) return state;
  return { ...state, drillsPausedAt: now };
}

/** 再開。止めていた時間は数えない */
export function resumeDrills(state: MiningState, now: number): MiningState {
  if (state.drillsPausedAt <= 0) return state;
  const stopped = Math.max(0, now - state.drillsPausedAt);
  return {
    ...state,
    drillsPausedAt: 0,
    drillsAt: state.drillsAt > 0 ? state.drillsAt + stopped : 0,
  };
}
