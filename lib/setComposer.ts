import { getQuestionWeight } from "./questionWeight";
import { isRetained } from "./retention";
import { interleaveReask } from "./reask";
import { WordStat } from "./types";

/**
 * 10問の組み立て（学習中の語の枠と、正答率に応じた新しい語の数）。
 *
 * 語を3つに分けて扱う：
 *   - 学習中：答えたことがあり、まだ連続2回正解していない語（覚えかけ）
 *   - 復習　：連続2回以上正解した語（間隔反復で期日に出す）
 *   - 未着手：まだ答えていない語
 *
 * 同時に覚えかけで持つ語は ACTIVE_LEARNING_MAX まで。新しい語（取り込み待ちの
 * 先頭）はその枠に空きがあり、かつ直近の正答率が高いときだけ足す。
 * 正答率に合わせて流量を変え、外してばかりで流れが切れる
 * のも、知っている語ばかりで退屈なのも避ける。
 *
 * 学習中の語が枠より多い（シャッフル周回で一度落としただけの語が大量にあるなど）
 * あいだは、最近答えた20語だけを出し、新しい語は足さない。枠の語が復習へ
 * 上がると、あふれた語が最近答えた順に（時刻が同じならやさしい順に）枠へ入る。
 * まだ答えていない語は難易度順に取り込む。
 */

/** 同時に覚えかけで持つ語の上限 */
export const ACTIVE_LEARNING_MAX = 20;

/** 学習中から復習へ移る連続正解数 */
const STABLE_STREAK = 2;

/**
 * 直近の正答率から、1セットに足してよい新しい語の数。
 * 高いほど多く、6割を切ったら足さない。
 *
 * 新しい語・入れ直し・覚えかけは外しやすい語なので、混ぜるほど正答率は下がる。
 * 以前は8割で2語・7割で1語・7割未満で0語と絞っていて、正答率が8割前後に張り付き
 * 流量が0.2語/問で止まった。いまは8割で3語・7割で2語・6割で1語まで流し、
 * 正答率はおよそ7割台に落ち着く（外れが続かないよう並べ方は arrangeSet が担う）。
 */
export function newWordQuota(accuracy: number): number {
  if (accuracy >= 0.9) return 4;
  if (accuracy >= 0.8) return 3;
  if (accuracy >= 0.7) return 2;
  if (accuracy >= 0.6) return 1;
  return 0;
}

function isAttempted(stat: WordStat | undefined): boolean {
  return (stat?.correct ?? 0) + (stat?.wrong ?? 0) > 0;
}

/**
 * 学習中（覚えかけ）の語か。連続正解数を持たない古いデータは、
 * 定着済み（isRetained）でなければ学習中とみなす。
 */
export function isLearning(stat: WordStat | undefined): boolean {
  if (!isAttempted(stat)) return false;
  const streak = stat?.correctStreak;
  if (typeof streak === "number" && Number.isFinite(streak)) return streak < STABLE_STREAK;
  return !isRetained(stat);
}

export interface ComposeSetInput {
  /** 出題してよい語（解放プール） */
  pool: number[];
  stats: WordStat[];
  /** 語ごとの難易度の順位（小さいほどやさしい）。無い語は末尾扱い */
  difficultyRank: (index: number) => number;
  /** 抽選から外す語（直近に正解した語など） */
  excluded: number[];
  /** 必ず入れ直す語（lib/reask.ts） */
  reask: number[];
  /** 直近の正答率（0〜1） */
  accuracy: number;
  /** 1セットの問題数 */
  size: number;
  now?: number;
  random?: () => number;
}

export interface SetPlan {
  /** 出題順に並べた語 */
  indices: number[];
  /** そのうち新しく取り込んだ語 */
  intake: number[];
}

function pickWeighted(
  candidates: number[],
  weight: (i: number) => number,
  random: () => number,
): number | null {
  if (candidates.length === 0) return null;
  const weights = candidates.map((i) => Math.max(0.01, weight(i)));
  const total = weights.reduce((sum, w) => sum + w, 0);
  let cursor = random() * total;
  for (let k = 0; k < candidates.length; k += 1) {
    cursor -= weights[k];
    if (cursor <= 0) return candidates[k];
  }
  return candidates[candidates.length - 1];
}

/** 1セットを組み立てる。語が足りなければ size より少なく返す */
export function composeSet(input: ComposeSetInput): SetPlan {
  const { pool, stats, difficultyRank, accuracy, size } = input;
  const now = input.now ?? Date.now();
  const random = input.random ?? Math.random;
  const byDifficulty = (a: number, b: number) => difficultyRank(a) - difficultyRank(b);

  const reask = input.reask.slice(0, size);
  const used = new Set<number>([...input.excluded, ...reask]);

  // 学習中の語は、最近答えた順に枠へ入れる（同じ時刻・時刻なしはやさしい順）
  const learning = pool
    .filter((i) => isLearning(stats[i]))
    .sort((a, b) => (stats[b]?.lastAnswered ?? 0) - (stats[a]?.lastAnswered ?? 0) || byDifficulty(a, b));
  const active = learning.slice(0, ACTIVE_LEARNING_MAX);
  const overflow = learning.slice(ACTIVE_LEARNING_MAX);
  const review = pool.filter((i) => isAttempted(stats[i]) && !isLearning(stats[i]));
  const fresh = pool.filter((i) => !isAttempted(stats[i]));

  const queue = [...overflow, ...fresh].sort(byDifficulty).filter((i) => !used.has(i));
  const quota = Math.min(
    newWordQuota(accuracy),
    Math.max(0, ACTIVE_LEARNING_MAX - active.length),
    Math.max(0, size - reask.length),
  );
  const intake = queue.slice(0, quota);
  for (const i of intake) used.add(i);

  // 残りは学習中（枠の中）と復習から、苦手・期日に寄せた重みで引く
  const practiced = [...active, ...review].filter((i) => !used.has(i));
  const picked: number[] = [];
  const room = size - reask.length - intake.length;
  while (picked.length < room) {
    const next = pickWeighted(
      practiced.filter((i) => !used.has(i)),
      (i) => getQuestionWeight(stats[i], accuracy, now),
      random,
    );
    if (next === null) break;
    used.add(next);
    picked.push(next);
  }

  // 学習中・復習だけでは埋まらない（始めたばかりなど）ときは、取り込み待ちから足す
  for (const i of queue) {
    if (picked.length + intake.length + reask.length >= size) break;
    if (used.has(i)) continue;
    used.add(i);
    intake.push(i);
  }

  return { indices: arrangeSet(picked, intake, reask, stats), intake };
}

/** いくつかの列から1つずつ順に取り出して1本にする */
function roundRobin(lists: number[][]): number[] {
  const result: number[] = [];
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let k = 0; k < longest; k += 1) {
    for (const list of lists) if (k < list.length) result.push(list[k]);
  }
  return result;
}

/**
 * 1セットの並べ方。外しやすい語（入れ直し・新しい語・覚えかけの語）が
 * 続かないよう、正解しやすい復習の語の間に散らす。外れが続くと手が止まり、
 * 流れ（フロー）が切れるため。外しやすい語のほうが多いときは、復習の語を
 * 等間隔に挟む。入れ直しは先頭に来ない（直前のセットで落としたばかりなので）。
 */
export function arrangeSet(
  picked: number[],
  intake: number[],
  reask: number[],
  stats: WordStat[],
): number[] {
  const easy = picked.filter((i) => !isLearning(stats[i]));
  const learningPicked = picked.filter((i) => isLearning(stats[i]));
  const hard = roundRobin([reask, intake, learningPicked]);
  if (hard.length <= easy.length) return interleaveReask(easy, hard);
  // 外しやすい語が多い：復習の語を外しやすい語の間へ等間隔に挟む。
  // 入れ直しが先頭に来ないよう、先頭は入れ直し以外から始める
  const arranged = interleaveReask(hard, easy);
  if (reask.includes(arranged[0])) {
    const swap = arranged.findIndex((i) => !reask.includes(i));
    if (swap > 0) [arranged[0], arranged[swap]] = [arranged[swap], arranged[0]];
  }
  return arranged;
}
