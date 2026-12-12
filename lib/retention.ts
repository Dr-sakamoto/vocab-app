import { hasRecoveredFromMistakes } from "./flashWeight";
import { KNOWN_ON_FIRST_SIGHT_STREAK } from "./reviewSchedule";
import { SessionAnswer, WordStat } from "./types";

/**
 * 「定着済み」と名乗るのに最低限必要な正解数。
 *
 * 1回の正解はまぐれと区別できない。この 2 という値は新しく決めたものではなく、
 * すでに出題側で使われている閾値をそのまま借りている：
 * getQuestionWeight は `wrong === 0 && correct >= 2` で出現を 0.45 まで落とし、
 * getFlashWeight も同じ条件で 0.3 に落とす。つまり出題ロジックは以前から
 * 「正解2回で定着」とみなして振る舞っており、リングはそれを可視化するだけ。
 */
const RETAINED_MIN_CORRECT = 2;

/**
 * 初めて出した語に迷わず正解し、既知の語として1週間後の復習へ回された語か
 * （lib/reviewSchedule.ts の KNOWN_ON_FIRST_SIGHT_STREAK）。
 *
 * 正解は1回だけで、その後ひとつも間違えていない。出題側はこの語を
 * 「もう知っている」として覚えかけの枠から外すので、表示側（定着数・地層図・岩盤・
 * 定着レベル）も同じく定着として数える。数えないと、知っている語を何百語流しても
 * 定着数が1週間動かず、語彙力のある人ほどペースが遅く見える。
 */
export function isKnownOnFirstSight(stat: WordStat | undefined): boolean {
  if (!stat) return false;
  if (stat.correct !== 1 || stat.wrong !== 0) return false;
  return (stat.correctStreak ?? 0) >= KNOWN_ON_FIRST_SIGHT_STREAK;
}

/**
 * その語が定着済みか。
 *
 * 初見で即答した既知の語（isKnownOnFirstSight）は、正解1回でも定着に数える。
 * それ以外は条件が2つで、どちらも既存のチューニングから借りている：
 *   1. 正解を RETAINED_MIN_CORRECT 回以上積んでいる（まぐれ除け）
 *   2. 誤答に対して正解が十分多い（hasRecoveredFromMistakes、誤答1回につき正解2回）
 *
 * 2 を独自に定義せず苦手フラッシュの卒業ラインを共有しているので、
 * 「苦手フラッシュを卒業した語」と「リングで定着に数える語」がズレない。
 */
export function isRetained(stat: WordStat | undefined): boolean {
  if (isKnownOnFirstSight(stat)) return true;
  const correct = stat?.correct ?? 0;
  if (correct < RETAINED_MIN_CORRECT) return false;
  return hasRecoveredFromMistakes(stat);
}

/**
 * 定着ドーナツで使う6段階。数字が大きいほど定着が進んでいる（順位が色から読める）。
 * 0 は「未出題」＝一度も出題されていない語。Lv.1 以降と違い、正解を積む機会自体が
 * まだない語なので、「出題されたが正解できていない語（Lv.1）」とは区別する。
 */
export interface RetentionLevel {
  level: 0 | 1 | 2 | 3 | 4 | 5;
  label: string;
  color: string;
}

/**
 * 6段階の色。灰色（未出題）→黄（育ってきた）→緑（定着）へ、輝度が単調に
 * 上がる連続スケール。「灰色＝まだ手つかず」「黄＝育ってきた」「緑＝定着」
 * という信号機的な直感に合わせており、一目で段階の進み具合がわかることを
 * 優先している。全色 --surface-0(#12141A) 上で 4.5:1 以上。
 * リング側は隣接する段どうしの境目が輝度差だけでは見えづらいため、
 * RetentionRing の SEGMENT_GAP（区間の隙間）で区切って見分けられるようにしている。
 *
 * 以前の版は隣接段の色相差が乏しく、暗い画面だと境目が見えにくかった。
 * 現在の版は段ごとに色相（暖色グレー→金→オリーブ黄→黄緑→緑→ミント緑）を
 * はっきりずらしつつ、彩度は抑えめにして他のUI要素と喧嘩しないようにしている。
 */
export const RETENTION_LEVELS: RetentionLevel[] = [
  { level: 0, label: "未出題", color: "#92897f" },
  { level: 1, label: "Lv.1", color: "#bc9837" },
  { level: 2, label: "Lv.2", color: "#bbb236" },
  { level: 3, label: "Lv.3", color: "#abca61" },
  { level: 4, label: "Lv.4", color: "#a7d992" },
  { level: 5, label: "Lv.5", color: "#b1e1c0" },
];

/**
 * その語の定着レベル（0〜5）。
 *
 * 正解数の累積で緩やかに進み、最終段階（Lv.5）だけは isRetained と同じ
 * hasRecoveredFromMistakes も要求する。正解を8回以上積んでいても
 * 誤答から回復し切れていない語は Lv.4 に留める。
 * 一度も出題されていない語（correct・wrong ともに0）だけを「未出題」とし、
 * 出題されたが1問も正解できていない語（wrong > 0）は Lv.1 に区別する。
 */
export function getRetentionLevel(stat: WordStat | undefined): RetentionLevel["level"] {
  // 初見で即答した既知の語は、正解2〜3回ぶん（Lv.3）から始める
  if (isKnownOnFirstSight(stat)) return 3;
  const correct = stat?.correct ?? 0;
  const wrong = stat?.wrong ?? 0;
  if (correct === 0 && wrong === 0) return 0;
  if (correct === 0) return 1;
  if (correct === 1) return 2;
  if (correct <= 3) return 3;
  if (correct <= 7) return 4;
  return hasRecoveredFromMistakes(stat) ? 5 : 4;
}

/** 出題プールの語を定着レベルごとに数える。戻り値の添字は level と一致（0=未出題〜5=Lv.5） */
export function countRetentionLevels(indices: number[], stats: WordStat[]): number[] {
  const counts = [0, 0, 0, 0, 0, 0];
  for (const i of indices) {
    counts[getRetentionLevel(stats[i])] += 1;
  }
  return counts;
}

/** 出題プール（VOCAB_ITEMS の添字）のうち定着済みの語数 */
export function countRetained(indices: number[], stats: WordStat[]): number {
  let count = 0;
  for (const i of indices) {
    if (isRetained(stats[i])) count += 1;
  }
  return count;
}

/** 回答から、その1問を終えたあとの統計を導く */
function applyAnswer(prev: WordStat, correct: boolean): WordStat {
  return correct
    ? { correct: prev.correct + 1, wrong: prev.wrong }
    : { correct: prev.correct, wrong: prev.wrong + 1 };
}

/**
 * このセットで定着済みの語数がいくつ増えたか（減ったら負の数）。
 *
 * セット中に触れていない語は状態が変わりようがないので、プール全体を
 * 走査せずセットの回答だけから正確に出せる。SessionAnswer は回答直前の
 * 統計（previousCorrect/previousWrong）を持っているため、前後の差が取れる。
 *
 * 1セットで同じ語が2回出ることは seenInPlay が防いでいるが、万一重複しても
 * 「最初の回答の直前」と「最後の回答の直後」で比較するので二重に数えない。
 */
export function countRetentionGain(answers: SessionAnswer[] | null): number {
  if (!answers || answers.length === 0) return 0;

  const before = new Map<string, WordStat>();
  const after = new Map<string, WordStat>();

  for (const a of answers) {
    // 4択の正解は定着として数えない（lib/quizSet.ts の applySetToStats と同じ）
    if (a.choice && a.correct) continue;
    const prev: WordStat = { correct: a.previousCorrect, wrong: a.previousWrong };
    if (!before.has(a.id)) before.set(a.id, prev);
    after.set(a.id, applyAnswer(prev, a.correct));
  }

  let gain = 0;
  for (const [id, afterStat] of after) {
    const wasRetained = isRetained(before.get(id));
    const isNowRetained = isRetained(afterStat);
    if (wasRetained === isNowRetained) continue;
    gain += isNowRetained ? 1 : -1;
  }
  return gain;
}

/**
 * 同じ語の統計2つのうち、回答を多く積んでいる（＝新しい）ほう。同数なら a。
 *
 * 統計（stats）は10問ぶんの採点が出そろってから裏でまとめて畳み込むので、
 * 1問ごとに採点が返った時点では、直前に答えたぶんがまだ入っていないことがある
 * （落とした語を次の10問で入れ直したときなど）。採点が返るたびに手元で進めた
 * 統計と見比べ、回答数の多いほうを「その回答の直前の統計」として使う。
 * 回答数は増える一方なので、多いほうが必ず新しい。
 */
export function newerStat(a: WordStat | undefined, b: WordStat | undefined): WordStat | undefined {
  if (!a) return b;
  if (!b) return a;
  return b.correct + b.wrong > a.correct + a.wrong ? b : a;
}

/**
 * 1問の採点を、定着の判定に使う正誤カウントへ反映する。
 * 4択の正解は定着として数えない（lib/quizSet.ts の applySetToStats と同じ）。
 * 4択で間違えたのは知らない証拠なので、記述式と同じく誤答として数える。
 */
export function statAfterAnswer(
  before: WordStat | undefined,
  correct: boolean,
  byChoice = false,
): WordStat {
  const prev: WordStat = { correct: before?.correct ?? 0, wrong: before?.wrong ?? 0 };
  if (byChoice && correct) return prev;
  return applyAnswer(prev, correct);
}

/**
 * この1問の正解で、その語が定着した（isRetained が偽から真に変わった）か。
 * 石板に「定着！」の札を出す合図（CLAUDE.md「採掘レイヤー」）。
 * 記述式の正解でだけ立つ。4択の正解・不正解では立たない。
 */
export function isRetentionMoment(
  before: WordStat | undefined,
  correct: boolean,
  byChoice = false,
): boolean {
  if (!correct || byChoice) return false;
  return !isRetained(before) && isRetained(statAfterAnswer(before, correct, byChoice));
}
