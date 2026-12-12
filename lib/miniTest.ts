import { hasRecoveredFromMistakes } from "./flashWeight";
import { getRetentionLevel } from "./retention";
import { WordStat } from "./types";

/**
 * 小テストモード（新しい語を覚える入口。CLAUDE.md「小テストモード」）。
 *
 * 流し続けるメインの出題とは別に、自分で選んで入るサブのモード。
 *   - 新しい語を10語ずつのセットで出し、全部正解するまで次のセットへ進まない。
 *     正解した語は抜け、間違えた語だけが後ろへ回って何度も出る（ループ）
 *   - 2セット目からは、セットの前に確認テストを挟む。これまでの苦手語から5問を選び、
 *     これも全部正解するまで次のセットへ進まない（再挑戦も、外した語だけがループする）
 *   - 同じ語を1回のループで MAX_MISSES 回外したら、その回は免除して先へ進める。
 *     統計上は苦手のまま残るので、メインの出題が「取り返せ」として拾い直す（詰み防止）
 *
 * ここは状態遷移だけを持つ純関数。出題の列への継ぎ足しと、採点結果の受け取りは
 * app/contexts/QuizGameContext.tsx が受け持つ。語は VOCAB_ITEMS の安定ID で持つ
 * （添字は収録語の追加でずれるが、保存した状態は次に開いたときも使う）。
 */

/**
 * 出題の流れ。stream＝区切り無しで流し続けるメインの出題、mini＝小テスト。
 * 小テストは新語の発掘場を建てると使える
 */
export type StudyMode = "stream" | "mini";

/** 1セットの新しい語の数 */
export const MINI_SET_SIZE = 10;
/** 確認テストの問題数 */
export const CHECK_SIZE = 5;
/** 確認テストのうち、直前のセットで外した語から必ず入れる数（少し間を空けた想起を確かめる） */
export const CHECK_FROM_LAST_SET = 2;
/** 1回のループで同じ語を外せる回数。これに届いたらその回は免除する */
export const MAX_MISSES = 3;

export type MiniStage = "learn" | "check";

export interface MiniTestState {
  /** いまのループ（セットか確認テスト）の通し番号。古いループの回答を取り違えないために使う */
  round: number;
  stage: MiniStage;
  /** いま（または直前に）解いているセットの番号（1始まり） */
  setNumber: number;
  /** このループで出す語 */
  words: string[];
  /** まだ正解していない語。出す順（外した語は後ろへ回る） */
  remaining: string[];
  /** このループで外した回数 */
  misses: Record<string, number>;
  /** 直前のセットで一度でも外した語（確認テストの選び方に使う） */
  lastSetMissed: string[];
  /** 直前のセットの語 */
  lastSetWords: string[];
}

/** ループの切り替わりで石板の列に挟む、フレーバーテキストの札 */
export interface MiniFlavor {
  title: string;
  note: string;
}

/** 新しいセットを始める。新しい語が無ければ null（小テストは出し切った） */
export function startLearnSet(
  prev: MiniTestState | null,
  fresh: string[],
): MiniTestState | null {
  const words = fresh.slice(0, MINI_SET_SIZE);
  if (words.length === 0) return null;
  return {
    round: (prev?.round ?? 0) + 1,
    stage: "learn",
    // 確認テストは直前のセットの番号のまま持つので、どちらからでも +1
    setNumber: prev ? prev.setNumber + 1 : 1,
    words,
    remaining: [...words],
    misses: {},
    lastSetMissed: prev?.lastSetMissed ?? [],
    lastSetWords: prev?.lastSetWords ?? [],
  };
}

/** 確認テストを始める */
export function startCheck(prev: MiniTestState, words: string[]): MiniTestState {
  return {
    round: prev.round + 1,
    stage: "check",
    setNumber: prev.setNumber,
    words: [...words],
    remaining: [...words],
    misses: {},
    lastSetMissed: prev.lastSetMissed,
    lastSetWords: prev.lastSetWords,
  };
}

/**
 * 採点が返った1問をループへ反映する。
 * 正解なら抜け、外したら後ろへ回す（MAX_MISSES 回目なら免除して抜く）。
 * このループの語でない（もう抜けた・別のループの）回答は無視する。
 */
export function recordAnswer(state: MiniTestState, id: string, correct: boolean): MiniTestState {
  if (!state.remaining.includes(id)) return state;
  const rest = state.remaining.filter((w) => w !== id);
  if (correct) return { ...state, remaining: rest };
  const misses = (state.misses[id] ?? 0) + 1;
  return {
    ...state,
    misses: { ...state.misses, [id]: misses },
    remaining: misses >= MAX_MISSES ? rest : [...rest, id],
  };
}

/** このループを抜けたか（全部正解した、または免除した） */
export function isRoundClear(state: MiniTestState): boolean {
  return state.remaining.length === 0;
}

/** このループで外したことのある語 */
export function missedWords(state: MiniTestState): string[] {
  return state.words.filter((w) => (state.misses[w] ?? 0) > 0);
}

/**
 * 列へ継ぎ足す語。まだ正解していない語のうち、いま列で答えを待っている
 * （出したが採点が返っていない）語を除いたもの。外した語は採点が返った時点で
 * 後ろへ回っているので、待っている語の後ろにもう一度並ぶ。
 */
export function nextBatch(state: MiniTestState, pending: ReadonlySet<string>): string[] {
  return state.remaining.filter((w) => !pending.has(w));
}

export interface AdvanceInput {
  /** まだ答えたことの無い語（難易度順）。次のセットに使う */
  fresh: string[];
  /** 確認テストの語（pickCheckWords）。セットを抜けたときだけ使う */
  check: string[];
  /** 確認テストを挟むか（苦手特訓場を建てていれば挟む） */
  checkEnabled: boolean;
}

/**
 * ループを抜けたあと、次のループへ進める。
 * セット → 確認テスト（挟むなら）→ 次のセット → … の順。
 * state が null なら新しい語を出し切った（小テストは終わり）。
 */
export function advanceRound(
  state: MiniTestState,
  input: AdvanceInput,
): { state: MiniTestState | null; flavor: MiniFlavor } {
  if (state.stage === "learn") {
    const finished: MiniTestState = {
      ...state,
      lastSetMissed: missedWords(state),
      lastSetWords: state.words,
    };
    if (input.checkEnabled && input.check.length > 0) {
      return {
        state: startCheck(finished, input.check),
        flavor: {
          title: `第${state.setNumber}セット クリア`,
          note: `確認テスト：苦手から${input.check.length}問。全問正解で次のセットへ`,
        },
      };
    }
    const next = startLearnSet(finished, input.fresh);
    return {
      state: next,
      flavor: next
        ? {
            title: `第${state.setNumber}セット クリア`,
            note: `第${next.setNumber}セット：新しい語${next.words.length}語。全問正解で次へ`,
          }
        : { title: `第${state.setNumber}セット クリア`, note: "新しい語はもう残っていない" },
    };
  }
  const next = startLearnSet(state, input.fresh);
  return {
    state: next,
    flavor: next
      ? {
          title: "確認テスト 合格",
          note: `第${next.setNumber}セット：新しい語${next.words.length}語。全問正解で次へ`,
        }
      : { title: "確認テスト 合格", note: "新しい語はもう残っていない" },
  };
}

/** セットの始まり（小テストに入った・続きから再開した）の札 */
export function startFlavor(state: MiniTestState): MiniFlavor {
  if (state.stage === "check") {
    return {
      title: "確認テスト",
      note: `苦手から${state.words.length}問。全問正解で次のセットへ`,
    };
  }
  return {
    title: `小テスト 第${state.setNumber}セット`,
    note: `新しい語${state.words.length}語。全問正解で次へ`,
  };
}

export interface CheckCandidate {
  id: string;
  stat: WordStat | undefined;
  /** 前に間違えた語（「取り返せ」）か */
  revenge: boolean;
}

/** 苦手な語か：定着 Lv.1〜2、取り返せ、または誤答を取り返しきれていない */
export function isWeakWord(candidate: CheckCandidate): boolean {
  const level = getRetentionLevel(candidate.stat);
  if (level === 0) return false;
  if (level <= 2 || candidate.revenge) return true;
  return !hasRecoveredFromMistakes(candidate.stat);
}

/**
 * 苦手の度合い。大きいほど確認テストに入りやすい。
 * 定着 Lv が低いほど・取り返せ・誤答の比が大きいほど高い。
 */
export function weaknessScore(candidate: CheckCandidate): number {
  const level = getRetentionLevel(candidate.stat);
  const correct = candidate.stat?.correct ?? 0;
  const wrong = candidate.stat?.wrong ?? 0;
  return (3 - Math.min(level, 3)) * 2 + (candidate.revenge ? 2 : 0) + wrong / (correct + 1);
}

export interface PickCheckInput {
  /** これまでに答えたことのある語 */
  candidates: CheckCandidate[];
  /** 直前のセットで外した語 */
  lastSetMissed: string[];
  /** 直前のセットの語 */
  lastSetWords: string[];
  size?: number;
  random?: () => number;
}

/**
 * 確認テストの語を選ぶ。
 *   1. 直前のセットで外した語から CHECK_FROM_LAST_SET 語（ループで覚えた直後ではなく、
 *      少し間を空けてもう一度思い出せるかを確かめる）
 *   2. 残りは、これまでの苦手語から苦手の度合いが高い順（同じくらいなら少し散らす）。
 *      直前のセットの語はループで何度も見たばかりなので、ここでは選ばない
 *   3. 苦手語が足りなければ、直前のセットの語で埋める
 * 並びは、直前のセットの語を後ろへ回す（ループで最後に出し直した語が、確認テストの
 * 1問目に続けて出ると間が空かない）。
 */
export function pickCheckWords(input: PickCheckInput): string[] {
  const size = input.size ?? CHECK_SIZE;
  const random = input.random ?? Math.random;
  const picked: string[] = [];
  const add = (id: string) => {
    if (picked.length < size && !picked.includes(id)) picked.push(id);
  };

  for (const id of input.lastSetMissed.slice(0, CHECK_FROM_LAST_SET)) add(id);

  const lastSet = new Set(input.lastSetWords);
  const weak = input.candidates
    .filter((c) => !lastSet.has(c.id) && isWeakWord(c))
    .map((c) => ({ id: c.id, score: weaknessScore(c) + random() * 0.5 }))
    .sort((a, b) => b.score - a.score);
  for (const { id } of weak) add(id);

  for (const id of input.lastSetMissed) add(id);
  const rest = input.lastSetWords.filter((id) => !picked.includes(id));
  // 直前のセットの語は順番どおりだと毎回同じ語になるので混ぜる
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  for (const id of rest) add(id);
  const fromLastSet = new Set(input.lastSetWords);
  return [
    ...picked.filter((id) => !fromLastSet.has(id)),
    ...picked.filter((id) => fromLastSet.has(id)),
  ];
}

/** 保存した値を安全に読む。形が崩れていれば null（最初から） */
export function normalizeMiniTestState(raw: unknown): MiniTestState | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const s = raw as Partial<MiniTestState>;
  const ids = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  if (s.stage !== "learn" && s.stage !== "check") return null;
  const words = ids(s.words);
  if (words.length === 0) return null;
  const misses: Record<string, number> = {};
  if (s.misses && typeof s.misses === "object") {
    for (const [id, n] of Object.entries(s.misses)) {
      if (typeof n === "number" && Number.isFinite(n) && n > 0) misses[id] = Math.floor(n);
    }
  }
  return {
    round: Number.isInteger(s.round) && (s.round as number) > 0 ? (s.round as number) : 1,
    stage: s.stage,
    setNumber:
      Number.isInteger(s.setNumber) && (s.setNumber as number) > 0 ? (s.setNumber as number) : 1,
    words,
    remaining: ids(s.remaining).filter((id) => words.includes(id)),
    misses,
    lastSetMissed: ids(s.lastSetMissed),
    lastSetWords: ids(s.lastSetWords),
  };
}

/**
 * 保存した状態の語のうち、収録語から消えた語を落とす（収録語の入れ替えへの備え）。
 * 残りが無くなったループは抜けたものとして扱われる。
 */
export function dropUnknownWords(state: MiniTestState, known: (id: string) => boolean): MiniTestState {
  const keep = (list: string[]) => list.filter(known);
  return {
    ...state,
    words: keep(state.words),
    remaining: keep(state.remaining),
    lastSetMissed: keep(state.lastSetMissed),
    lastSetWords: keep(state.lastSetWords),
  };
}
