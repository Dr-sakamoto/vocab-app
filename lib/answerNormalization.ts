function kanaToHiragana(value: string): string {
  return String(value ?? "").replace(/[ァ-ヶ]/g, char =>
    String.fromCharCode(char.charCodeAt(0) - 0x60),
  );
}

// 「（データを）検索する」のような用法注記を、括弧記号ごと除去する。
// 訳語全体が括弧内に収まっている場合など、除去すると空文字になるときは
// 注記を落とさず元の文字列のまま返す。
function stripParenthetical(value: string): string {
  const stripped = value.replace(/\([^()]*\)/g, "");
  return stripped.trim() ? stripped : value;
}

export function normalizeAnswer(value: string): string {
  const base = kanaToHiragana(String(value ?? ""))
    .normalize("NFKC")
    .replace(/[~～〜∼]/g, "〜")
    .replace(/[‐-‒–—―ーｰ]/g, "ー");

  return stripParenthetical(base)
    .replace(/[、。，．・･!！?？"'“”‘’`´()[\]{}<>＜＞「」『』【】]/g, "")
    .trim()
    .replace(/\s+/g, "")
    .toLowerCase();
}

export function normalizeForMorphology(value: string): string {
  const base = kanaToHiragana(String(value ?? ""))
    .normalize("NFKC")
    .replace(/[~～〜∼]/g, "〜")
    .replace(/[‐-‒–—―ーｰ]/g, "ー");

  return stripParenthetical(base)
    .replace(/[、。，．・･!！?？"'“”‘’`´()[\]{}<>＜＞「」『』【】]/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/** 「admire A for B」のように、目的語の位置を A・B で示した見出しか */
export function hasPlaceholder(target: string): boolean {
  return /\b[AB]\b/.test(target);
}

const PARTICLES_ONLY =
  /^(?:について|に対して|によって|として|から|まで|より|[をにがはのとでへもや])*$/;

/**
 * 「Aを」「AをBに」のように、助詞と A・B だけで意味の中心の語が無い回答か。
 * 英語の前置詞の訳は「〜から」のように助詞だけで正しいので、
 * 訳が必ず動詞を含む見出し（A・B 入りの句と動詞）でだけ使う。
 */
export function isFragmentAnswer(
  input: string,
  target: string,
  partOfSpeech?: string,
): boolean {
  if (!hasPlaceholder(target) && partOfSpeech !== "verb") return false;
  return PARTICLES_ONLY.test(normalizeAnswer(input).replace(/[ab〜]/g, ""));
}
