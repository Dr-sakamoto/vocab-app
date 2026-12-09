// カナリアのタイマー（ポモドーロ）。坑道に連れて行ったカナリアが、25分ごとに鳴いて知らせる。
// 鳴くだけで出題も入力も止めない（CLAUDE.md「フロー状態」）。休むかどうかは本人が決める。
// UI から切り離した純粋関数にして、テストできるようにしている。

/** カナリアが鳴くまでの時間（ポモドーロの1本） */
export const CANARY_PERIOD_MS = 25 * 60_000;

/** これ以上出題画面を離れていたら休憩したとみなし、次に戻ったとき最初から数え直す */
export const CANARY_BREAK_MS = 5 * 60_000;

/** 鳴いたあと、札に「鳴いた」と出しておく時間 */
export const CANARY_SONG_MS = 8_000;

export interface CanaryState {
  /** 次に鳴くまでの残り時間（ミリ秒） */
  remainingMs: number;
  /** これまでに鳴いた回数（25分を何本燃やしきったか） */
  songs: number;
  /** いま鳴いている最中か（鳴いてから CANARY_SONG_MS のあいだ） */
  singing: boolean;
}

export function canaryState(startedAt: number, now: number, periodMs = CANARY_PERIOD_MS): CanaryState {
  const elapsed = Math.max(0, now - startedAt);
  const songs = Math.floor(elapsed / periodMs);
  const intoPeriod = elapsed - songs * periodMs;
  return {
    remainingMs: periodMs - intoPeriod,
    songs,
    singing: songs > 0 && intoPeriod < CANARY_SONG_MS,
  };
}

/**
 * 出題画面に戻ってきたときの数え始め。離れていたのが休憩ぶん（CANARY_BREAK_MS）以上なら
 * 今から数え直し、短ければ前の続きから数える。
 */
export function resumeCanary(startedAt: number | null, leftAt: number | null, now: number): number {
  if (startedAt === null || leftAt === null) return startedAt ?? now;
  return now - leftAt >= CANARY_BREAK_MS ? now : startedAt;
}

/** 残り時間の表示。1分以上は「あと12分」、1分未満は「あと42秒」 */
export function formatCanaryRemaining(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  if (seconds >= 60) return `あと${Math.ceil(seconds / 60)}分`;
  return `あと${seconds}秒`;
}
