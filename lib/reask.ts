/**
 * 間違えた語の出し直し（同じセッションの中での短い間隔の復習）。
 *
 * 重み付き抽選（lib/questionWeight.ts）でも落とした語は出やすいが、確率なので
 * 何十問も出てこないことがある。覚えかけの語は、正解を見た直後よりも
 * 少し間を置いてもう一度思い出すほうが残る（間隔を空けた想起）。そこで、
 * 採点で落とした語は次に継ぎ足す10問の中へ確実に入れ直す。
 *
 * 継ぎ足しは窓が末尾に近づいたとき（そのセットの7〜8問目を確定したころ）に
 * 引くので、入れ直した語はおおむね10〜20問後にもう一度出る。採点がまだ
 * 返っていない語はその次の継ぎ足しで拾う。
 */

/** 1セット（10問）に入れ直す語の上限。多すぎると新しい語や復習が押し出される */
export const REASK_MAX_PER_SET = 3;

interface ReaskEntry {
  poolIndex: number;
  outcome: { correct: boolean } | null;
}

/**
 * 出し直す語（VOCAB_ITEMS の添字）を、落とした順に最大 max 語返す。
 *
 * 対象は「採点で不正解になり、そのあとまだ一度も出し直していない語」。
 * 出し直した語をまた落とせば、その回答が新しい「落とした」になって再び拾われる。
 * 採点待ちの語（outcome が null）は正誤が分からないので拾わない。
 */
export function pickReaskIndices(
  entries: ReaskEntry[],
  max: number = REASK_MAX_PER_SET,
): number[] {
  if (max <= 0) return [];
  // 語ごとに、最後に出した位置
  const lastShown = new Map<number, number>();
  entries.forEach((entry, i) => lastShown.set(entry.poolIndex, i));

  const picked: number[] = [];
  entries.forEach((entry, i) => {
    if (picked.length >= max) return;
    if (!entry.outcome || entry.outcome.correct) return;
    // 落としたあとにもう出している（出し直し済み、または出し直しが採点待ち）
    if (lastShown.get(entry.poolIndex) !== i) return;
    if (picked.includes(entry.poolIndex)) return;
    picked.push(entry.poolIndex);
  });
  return picked;
}

/**
 * 出し直す語を、ほかの語の間に散らして1セットに並べる。
 *
 * 先頭に固めると、落とした直後に続けて出たように見えて間が空かない。
 * 等間隔に差し込み、出し直しどうしも隣り合わせない（例：10問に3語なら 3・5・8 問目＝添字 2・4・7）。
 */
export function interleaveReask(others: number[], reask: number[]): number[] {
  if (reask.length === 0) return [...others];
  const total = others.length + reask.length;
  const slots = new Set(
    reask.map((_, k) => Math.round(((k + 1) * total) / (reask.length + 1)) - 1),
  );
  const result: number[] = [];
  let o = 0;
  let r = 0;
  for (let i = 0; i < total; i += 1) {
    if ((slots.has(i) && r < reask.length) || o >= others.length) {
      result.push(reask[r]);
      r += 1;
    } else {
      result.push(others[o]);
      o += 1;
    }
  }
  return result;
}
