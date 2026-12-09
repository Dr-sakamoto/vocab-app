/**
 * 4択モード（CLAUDE.md「4択モード」）の選択肢づくりと答え合わせ。
 *
 * 記述式の代わりではなく、スマホで量をこなすための補助。ここで作る正解は
 * 定着として数えない（lib/quizSet.ts の applySetToStats が 4択の正解を飛ばす）。
 *
 * 選択肢は「正解の訳語」1つと、紛らわしい訳語3つ。消去法で当たりにくいよう、
 * まず紛らわしい語（lib/vocab/confusables.ts）の訳、次に同じ品詞の語の訳を混ぜる。
 * 品詞が違う訳語は形（「〜する」「〜な」）で見分けがついてしまう。
 */
import type { VocabItem } from "./types";

/** 選択肢の数 */
export const CHOICE_COUNT = 4;

/**
 * 単語を見せてから選択肢を出すまでの間（ミリ秒）。この間に頭の中で思い出させる
 * （再認だけで済ませない）。押すものは無く、時間が来れば自動で出る。
 * 長いと1問ごとに待たされて流れが切れる（700 ミリ秒ではラグに感じた）ので、
 * 新しい石板がせり上がり終える（0.26 秒）のとほぼ同時に出す。
 */
export const CHOICE_REVEAL_DELAY_MS = 350;

/** 訳語どうしを見比べるための形。助詞・記号・空白の違いは同じ訳として扱う */
function comparable(text: string): string {
  return text
    .replace(/^[をにがへとで]/, "")
    .replace(/[\s〜~・、,()（）]/g, "")
    .toLowerCase();
}

/** 0 以上 1 未満を返す乱数。テストでは固定の列を渡す */
export type Random = () => number;

function shuffle<T>(items: T[], random: Random): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

/**
 * 4択の選択肢を作る。正解は `item.answers[0]`。
 *
 * - 紛らわしい語の訳（`confusableMeaning`）があれば最初に入れる
 * - 残りは同じ品詞の語の訳から無作為に。足りなければ品詞を問わず埋める
 * - 正解の別訳（`item.answers` のどれか）と同じ訳は選択肢に入れない（正解が2つになる）
 *
 * 選択肢を作れるだけの語が無いとき（収録語が極端に少ない）は、作れたぶんだけ返す。
 */
export function buildChoices(
  item: VocabItem,
  pool: readonly VocabItem[],
  random: Random = Math.random,
  confusableMeaning?: string | null,
): string[] {
  const correct = item.answers[0] ?? "";
  const taken = new Set<string>(item.answers.map(comparable));
  const distractors: string[] = [];
  const add = (text: string | undefined | null) => {
    if (!text || distractors.length >= CHOICE_COUNT - 1) return;
    const key = comparable(text);
    if (!key || taken.has(key)) return;
    taken.add(key);
    distractors.push(text);
  };

  add(confusableMeaning);

  const others = pool.filter((other) => other.id !== item.id);
  const samePos = others.filter((other) => other.partOfSpeech === item.partOfSpeech);
  for (const other of shuffle(samePos, random)) {
    if (distractors.length >= CHOICE_COUNT - 1) break;
    add(other.answers[0]);
  }
  for (const other of shuffle(others, random)) {
    if (distractors.length >= CHOICE_COUNT - 1) break;
    add(other.answers[0]);
  }

  return shuffle([correct, ...distractors], random);
}

/** 選んだ訳語が正解か。正解の別訳を選んだときも正解にする */
export function isCorrectChoice(item: VocabItem, chosen: string): boolean {
  const key = comparable(chosen);
  return key.length > 0 && item.answers.some((answer) => comparable(answer) === key);
}
