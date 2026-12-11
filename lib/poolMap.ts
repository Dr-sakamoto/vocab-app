import { POOL_TIERS } from "./poolTier";
import { isRetained } from "./retention";
import { PoolTier, WordStat } from "./types";

/** 地層図の1層（＝解放の1段階）。難易度順の何語目から何語目までか */
export interface PoolStratum {
  tier: PoolTier;
  /** 難易度順の順位で、この層の最初の語（0始まり） */
  from: number;
  /** この層の語数 */
  size: number;
  /** 定着済み（isRetained）の語数 */
  retained: number;
  /** 出題したが、まだ定着していない語数 */
  learning: number;
  /** 解放済みでまだ一度も出していない語数 */
  untouched: number;
  /** まだ解放されていない語数（岩盤の下） */
  locked: number;
  /** いまの解放の先端がこの層の中にある */
  current: boolean;
}

export interface PoolMap {
  strata: PoolStratum[];
  /** 解放した語数（難易度順の上位何語までか） */
  unlocked: number;
  totalWords: number;
}

function hasProgress(stat: WordStat | undefined): boolean {
  return (stat?.correct ?? 0) > 0 || (stat?.wrong ?? 0) > 0;
}

/**
 * 収録語全体を、解放の段階（Stage 1〜10）ごとの地層に分けて数える。
 * 上が浅い層（Stage 1）で、下へ行くほど難しい語。解放の先端（unlocked 語目）が
 * 「今ここ」になる。
 *
 * 層の境目は POOL_TIERS の minPool（プールが何語になったらその段階か）。
 * Stage n の層は「プールが Stage n になってから次の段階に上がるまでに増える語」で、
 * 難易度順の [minPool−1, 次の minPool−1) にあたる。
 *
 * 解放前の語でも、前に挑戦したことがあれば（旧プールで学習中だった語）
 * 出題対象に入っている（lib/vocabPool.ts）ので、locked には数えない。
 */
export function buildPoolMap(
  orderedIndices: number[],
  unlockedPoolSize: number,
  stats: WordStat[],
): PoolMap {
  const totalWords = orderedIndices.length;
  const unlocked = Math.max(0, Math.min(unlockedPoolSize, totalWords));
  const ascending = [...POOL_TIERS].sort((a, b) => a.minPool - b.minPool);

  const strata = ascending
    .map((tier, i) => {
      const from = Math.min(tier.minPool - 1, totalWords);
      const next = ascending[i + 1];
      const to = next ? Math.min(next.minPool - 1, totalWords) : totalWords;
      let retained = 0;
      let learning = 0;
      let untouched = 0;
      let locked = 0;
      for (let rank = from; rank < to; rank += 1) {
        const stat = stats[orderedIndices[rank]];
        if (isRetained(stat)) retained += 1;
        else if (hasProgress(stat)) learning += 1;
        else if (rank < unlocked) untouched += 1;
        else locked += 1;
      }
      return {
        tier,
        from,
        size: to - from,
        retained,
        learning,
        untouched,
        locked,
        current: unlocked > from && unlocked <= to && unlocked < totalWords
          ? true
          : unlocked >= totalWords && to === totalWords,
      };
    })
    .filter((stratum) => stratum.size > 0);

  return { strata, unlocked, totalWords };
}
