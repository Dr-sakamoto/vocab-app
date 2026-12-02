import { createHash } from "node:crypto";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

// =====================================================
// YouTube 拡張機能（youtube-vocab-extension）の端末間同期（サーバー専用）。
//
// ログインの代わりに「同期コード」を合言葉にする。同じコードを入れた端末
// （PC の Chrome と iPhone の Safari など）が、習得記録（wordStats）を
// この置き場で共有する。字幕は扱わない。置くのは語のIDと正誤の回数だけ。
//
// - コードは端末が作る 20 文字のランダムな文字列（約100ビット）。推測は現実的でない
// - DB にはコードそのものではなく SHA-256 を置く（DB が漏れてもコードは分からない）
// - 合わせ方は拡張機能の src/lib/syncMerge.ts と同じ。片方だけ変えない
//
// テーブル定義は supabase/migrations/20261202000000_add_extension_sync.sql。
// =====================================================

export interface SyncWordStat {
  correct: number;
  wrong: number;
  lastAnswered?: number;
  correctStreak?: number;
}

export type SyncWordStats = Record<string, SyncWordStat>;

/** Crockford base32（I・L・O・U を使わない）で 20 文字 */
const CODE_PATTERN = /^[0-9A-HJKMNP-TV-Z]{20}$/;
const MAX_WORDS = 20_000;
const MAX_KEY_LENGTH = 120;
const MAX_COUNT = 1_000_000;

/**
 * 入力されたコードを正規の形に揃える。ハイフン・空白は無視し、小文字は大文字に、
 * 読み違えやすい O→0、I・L→1 に直す。形が合わなければ null。
 */
export function normalizeSyncCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  return CODE_PATTERN.test(code) ? code : null;
}

export function hashSyncCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_COUNT;
}

/** 1語ぶんの記録として使えるか整える。形が崩れていれば null（その語だけ捨てる） */
function sanitizeStat(value: unknown): SyncWordStat | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (!isCount(v.correct) || !isCount(v.wrong)) return null;
  const stat: SyncWordStat = { correct: v.correct, wrong: v.wrong };
  if (typeof v.lastAnswered === "number" && Number.isFinite(v.lastAnswered) && v.lastAnswered >= 0) {
    stat.lastAnswered = v.lastAnswered;
  }
  if (isCount(v.correctStreak)) stat.correctStreak = v.correctStreak;
  return stat;
}

/**
 * 送られてきた wordStats を整える。認証なしの公開エンドポイントなので、
 * 形の崩れた語は捨て、語数が多すぎるものは丸ごと断る（null）。
 */
export function sanitizeWordStats(value: unknown): SyncWordStats | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > MAX_WORDS) return null;
  const out: SyncWordStats = {};
  for (const [key, raw] of entries) {
    if (!key || key.length > MAX_KEY_LENGTH) continue;
    const stat = sanitizeStat(raw);
    if (stat) out[key] = stat;
  }
  return out;
}

/**
 * 同じ語の記録が2つあるとき、どちらを残すか。最後に解答したのが新しいほうを残す。
 * 同じ時刻（どちらも未記録を含む）なら、解答数の多いほう → 正解の多いほう → 連続正解の
 * 多いほう。どの端末で合わせても同じ結果になるよう、順番に依らない決め方にしてある。
 */
function newerStat(a: SyncWordStat, b: SyncWordStat): SyncWordStat {
  const keys = [
    (s: SyncWordStat) => s.lastAnswered ?? -1,
    (s: SyncWordStat) => s.correct + s.wrong,
    (s: SyncWordStat) => s.correct,
    (s: SyncWordStat) => s.correctStreak ?? -1,
  ];
  for (const key of keys) {
    const diff = key(a) - key(b);
    if (diff !== 0) return diff > 0 ? a : b;
  }
  return a;
}

/** 2つの wordStats を語ごとに合わせる（拡張機能の mergeWordStats と同じ） */
export function mergeWordStats(a: SyncWordStats, b: SyncWordStats): SyncWordStats {
  const out: SyncWordStats = { ...a };
  for (const [key, stat] of Object.entries(b)) {
    const mine = out[key];
    out[key] = mine ? newerStat(mine, stat) : stat;
  }
  return out;
}

let cachedClient: SupabaseClient | null | undefined;

/** service_role で読み書きするクライアント。キーが無ければ null（＝同期できない） */
function getClient(): SupabaseClient | null {
  if (cachedClient !== undefined) return cachedClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  cachedClient =
    url && serviceKey
      ? createClient(url, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;
  return cachedClient;
}

export function isExtensionSyncConfigured(): boolean {
  return getClient() !== null;
}

/**
 * 置き場の記録と送られてきた記録を合わせて保存し、合わせた結果を返す。
 * 失敗したら null。同じコードからほぼ同時に送られると片方の分が抜けうるが、
 * 次の同期で端末側に残っている分が送り直されるので、そのまま受け入れる。
 */
export async function syncWordStats(code: string, incoming: SyncWordStats): Promise<SyncWordStats | null> {
  const client = getClient();
  if (!client) return null;
  const codeHash = hashSyncCode(code);
  const { data, error: readError } = await client
    .from("extension_sync")
    .select("word_stats")
    .eq("code_hash", codeHash)
    .maybeSingle();
  if (readError) {
    console.error("extension sync read failed", readError.message);
    return null;
  }
  const stored = sanitizeWordStats(data?.word_stats ?? {}) ?? {};
  const merged = mergeWordStats(stored, incoming);
  const { error: writeError } = await client
    .from("extension_sync")
    .upsert({ code_hash: codeHash, word_stats: merged, updated_at: new Date().toISOString() });
  if (writeError) {
    console.error("extension sync write failed", writeError.message);
    return null;
  }
  return merged;
}
