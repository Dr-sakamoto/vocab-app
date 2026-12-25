/**
 * 採掘レイヤーのうち、パチンコ寄りの演出・機能のオンオフ（設定画面で切り替える）。
 * どれも既定はオフ。掘る・鉱石を集める・集落で使う、という基本の層はオンオフに関わらず動く。
 *
 * - omen：予告（ヒビ・光る・金色・虹色）と告知（当たりの瞬間に石板が白く光る）
 * - fever：熱ゲージと確変（突入・継続抽選、確変中の上乗せ）
 * - ceiling：天井（標本なしで 180 振り目は標本確定）と残り振り数の表示
 */
import storage from "./storage";

export type PachinkoFeature = "omen" | "fever" | "ceiling";

export type PachinkoSettings = Record<PachinkoFeature, boolean>;

export const PACHINKO_FEATURES: { id: PachinkoFeature; label: string; description: string }[] = [
  { id: "omen", label: "予告・告知", description: "答えている間の足元の鉱石（ヒビ・光・金色・虹色）と、当たりの瞬間の石板の光" },
  { id: "fever", label: "熱ゲージ・確変", description: "正解でたまり、満タンで確変の抽選" },
  { id: "ceiling", label: "天井", description: "宝石なしで180振り目は宝石確定" },
];

const KEY = "vocab-pachinko";

export const DEFAULT_PACHINKO: PachinkoSettings = { omen: false, fever: false, ceiling: false };

/** 保存値を検証して読む。壊れていれば既定（すべてオフ） */
export function normalizePachinko(raw: unknown): PachinkoSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<string, unknown>>;
  return {
    omen: r.omen === true,
    fever: r.fever === true,
    ceiling: r.ceiling === true,
  };
}

export function loadPachinko(): PachinkoSettings {
  return normalizePachinko(storage.get<unknown>(KEY, null));
}

export function savePachinko(settings: PachinkoSettings): void {
  storage.set(KEY, settings);
}
