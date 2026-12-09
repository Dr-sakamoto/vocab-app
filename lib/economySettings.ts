/**
 * 採掘レイヤーのうち、施設・経済（集落・ドリル・石炭の消費）のオンオフ（設定画面で切り替える）。
 * 既定はオン。
 *
 * オフにすると「一時停止」になる：集落の入口を隠し、集落ページは停止中の案内だけを出す。
 * 持ち物・ツルハシ・建てた施設は残り、オンに戻すと続きから動く。
 * - 手掘りの資源鉱石は、オフの間も貯まる
 * - すでに建てた施設の機能（進捗ページ・苦手フラッシュ・新規フラッシュ）は使えたまま
 * - 標本鉱物・深い地層（採掘側）は影響を受けない
 */
import storage from "./storage";

export interface EconomySettings {
  enabled: boolean;
}

const KEY = "vocab-economy";

export const DEFAULT_ECONOMY: EconomySettings = { enabled: true };

/** 保存値を検証して読む。壊れていれば既定（オン）。明示的に false のときだけオフ */
export function normalizeEconomy(raw: unknown): EconomySettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<string, unknown>>;
  return { enabled: r.enabled !== false };
}

export function loadEconomy(): EconomySettings {
  return normalizeEconomy(storage.get<unknown>(KEY, null));
}

export function saveEconomy(settings: EconomySettings): void {
  storage.set(KEY, settings);
}
