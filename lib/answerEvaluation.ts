import kuromoji from "kuromoji";
import type { IpadicFeatures, Tokenizer } from "kuromoji";
import { normalizeAnswer, normalizeForMorphology } from "./answerNormalization";

const TOKENIZER_DIC_PATH = "node_modules/kuromoji/dict";
const IGNORE_POS = new Set(["助詞", "助動詞", "記号", "接頭詞", "フィラー"]);
const CONTENT_POS = new Set(["名詞", "動詞", "形容詞", "副詞"]);

const SYNONYM_GROUPS: string[][] = [
  ["軽減", "緩和", "和らげる", "軽くする", "改善", "改善する"],
  ["実行", "実施", "遂行", "行う", "実装", "導入"],
  ["調査", "検査", "精査", "吟味", "究明", "調べる"],
  ["影響", "反響", "余波", "結果"],
  ["遵守", "従う", "守る", "固守"],
  ["説得力", "有力", "納得"],
  ["回復力", "復元力", "しなやか", "立ち直る"],
  ["有害", "悪影響", "害", "不利益"],
  ["裕福", "富裕", "豊か", "金持ち"],
  ["相当", "かなり", "大幅", "実質的"],
  ["説明", "報告", "記述"],
  ["合意", "総意", "同意"],
  ["抑制", "制限", "抑える", "食い止める"],
  ["強調", "目立たせる", "浮き彫り", "際立たせる"],
  ["探す", "求める", "追求", "探索"],
  ["新しい", "斬新", "新規", "革新的"],
  ["一貫", "整合", "矛盾ない"],
  ["頼る", "依存", "信頼"],
  ["状況", "事情", "環境"],
  ["延期", "先延ばし", "繰り延べ", "後回し"],
  ["獲得", "取得", "入手", "得る"],
  ["包括", "総合", "網羅", "包括的"],
  ["促進", "推進", "奨励", "育成"],
  ["維持", "保つ", "保持", "持続"],
  ["弱める", "損なう", "侵食"],
  ["評価", "査定", "見積もり", "判断"],
  ["指示", "規定"],
  ["排出", "放出", "発散"],
  ["参加", "参画", "加わる"],
  ["遭遇", "出会う", "直面", "巡り合う"],
  ["配分", "割り当て", "配布", "分配"],
  ["減少", "低下", "衰退", "下落"],
  ["対処", "取り組む", "扱う"],
  ["補償", "埋め合わせ", "償う"],
  ["援助", "支援", "助け", "補助"],
  ["強化", "補強", "増強"],
  ["改訂", "修正", "改正", "見直し"],
  ["公開", "開示", "暴露", "明かす"],
  ["十分", "充分", "足りる"],
  ["制裁", "罰則", "処罰"],
  ["再現", "複製", "再作成"],
  ["激しい", "猛烈", "強烈", "熾烈"],
  ["予期", "予想", "想定", "見込み"],
  ["透明性", "明瞭性", "開放性"],
  ["交渉", "協議", "折衝"],
  ["描写", "描く", "表現"],
  ["採用", "募集", "雇用"],
  ["主に", "主として", "第一に"],
  ["制限", "限定", "限られる"],
  ["明確", "明らか", "はっきり", "明示"],
  ["同情", "共感", "思いやり", "哀れみ"],
  ["冒険", "挑戦"],
  ["廃止", "撤廃", "取り除く", "排除"],
  ["許す", "容赦", "赦免"],
  ["著名", "名声", "評判"],
  ["控えめ", "謙虚", "慎ましい"],
  ["汚染", "公害"],
  ["残酷", "冷酷", "非情"],
  ["恐ろしい", "ひどい", "ぞっとする"],
  ["跳ぶ", "跳躍", "飛び越える"],
  ["容量", "収容力"],
  ["混ぜる", "融合"],
  ["広大", "莫大", "膨大"],
  ["悲しみ", "悲嘆", "嘆き"],
  ["不可欠", "必須", "本質的", "重要"],
  ["構成", "部品", "要素"],
  ["混沌", "無秩序", "混乱"],
  ["思い出す", "回想", "想起"],
  ["改善", "改良", "好転"],
  ["適切", "妥当", "ふさわしい"],
  ["集まる", "集合", "集結"],
  ["大胆"],
  ["永続", "永久", "不変"],
  ["保証", "確信", "安心させる"],
  ["同期", "同調"],
  ["つかむ", "捕らえる"],
  ["受け入れる", "抱く"],
  ["自慢", "誇る"],
  ["使い果たす", "消耗", "疲弊"],
  ["制限", "限定"],
  ["記念", "祝賀"],
  ["支配", "優勢", "優位"],
  ["受動", "消極", "受け身"],
  ["慣れる", "順応"],
  ["言葉", "言語"],
  ["進化", "発展"],
  ["有能", "適任", "能力がある"],
  ["詐欺", "だます"],
  ["寮", "寄宿舎"],
  ["孤独", "独居"],
  ["侵入者", "侵入"],
  ["さまよう", "放浪", "歩き回る"],
  ["思いとどまらせる", "落胆"],
  ["課す", "押し付ける", "負わせる"],
  ["絶対", "完全"],
  ["燃えやすい", "可燃"],
  ["予測", "予言", "見通し"],
  ["褒め言葉", "賛辞"],
  ["遺物", "人工物"],
  ["削減", "減らす", "縮小"],
  ["避ける", "回避", "かわす"],
  ["栄養", "養う", "育てる"],
  ["幅広い", "多様", "広範"],
  ["証人", "目撃", "目撃者"],
  ["原始", "未開"],
  ["降格", "格下げ"],
  ["歪める", "誤って伝える"],
  ["没頭", "熱中"],
  ["控える", "慎む"],
  ["露骨", "明白", "あからさま"],
  ["除け者", "追放者"],
  ["詰まる", "窒息", "塞ぐ"],
  ["鮮明"],
  ["廊下", "通路"],
  ["生成", "生み出す", "発生"],
  ["ずさん", "だらしない"],
  ["対立", "衝突", "葛藤"],
  ["確信", "信念"],
  ["穏やか", "平静", "落ち着いた"],
  ["束", "包み"],
  ["注釈", "注記"],
  ["皮肉", "嫌味"],
  ["本能", "直感"],
  ["緩衝", "和らげる", "バッファ"],
  ["時代遅れ", "古い"],
  ["酸性"],
  ["識別", "見分ける"],
  ["合理", "理性", "論理的"],
  ["基礎", "土台"],
  ["活気", "鮮やか", "生き生き"],
];

let tokenizerPromise: Promise<Tokenizer> | undefined;
let synonymIndex: Map<string, Set<number>> | undefined;

function getTokenizer(): Promise<Tokenizer> {
  if (!tokenizerPromise) {
    tokenizerPromise = new Promise((resolve, reject) => {
      kuromoji.builder({ dicPath: TOKENIZER_DIC_PATH }).build((error, tokenizer) => {
        if (error) {
          console.error(
            `[answerEvaluation] kuromoji dictionary load failed (dicPath="${TOKENIZER_DIC_PATH}"). ` +
              "This happens once per server instance when the tokenizer is first built, not per request.",
            error,
          );
          reject(error);
        } else {
          resolve(tokenizer);
        }
      });
    });
  }
  return tokenizerPromise;
}

function kanaToHiragana(value: string): string {
  return String(value ?? "").replace(/[\u30A1-\u30F6]/g, char =>
    String.fromCharCode(char.charCodeAt(0) - 0x60),
  );
}

// kuromoji/IPADICは「いう」を「言う」と別の見出し語として扱うため、
// 表記ゆれが起きやすい語だけ個別に正規化する
const BASE_FORM_ALIASES: Record<string, string> = {
  "いう": "言う",
};

function tokenBase(token: IpadicFeatures): string {
  const base = token.basic_form && token.basic_form !== "*" ? token.basic_form : token.surface_form ?? "";
  return BASE_FORM_ALIASES[base] ?? base;
}

function tokenReading(token: IpadicFeatures): string {
  const reading = token.reading && token.reading !== "*" ? token.reading : tokenBase(token);
  return kanaToHiragana(normalizeAnswer(reading));
}

function isContentToken(token: IpadicFeatures): boolean {
  if (!token?.surface_form) return false;
  if (IGNORE_POS.has(token.pos)) return false;
  if (!CONTENT_POS.has(token.pos)) return false;
  return normalizeAnswer(token.surface_form).length > 0;
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values.filter(Boolean))];
}

function isKanaOnly(value: string): boolean {
  return /^[ぁ-ゖー〜]+$/.test(String(value ?? ""));
}

// 「飛び込む」を「とびこむ」「飛びこむ」と書いたような、同じ語のかな書きか。
// 読みが同じでも漢字が食い違えば同音異義語（昇華／消化）なので、片方の漢字が
// もう片方の漢字から順に抜き出せるときだけ認める。
function isKanaSpellingVariant(user: AnswerAnalysis, answer: AnswerAnalysis): boolean {
  const sameReading =
    readingWithoutParticles(user) === readingWithoutParticles(answer) ||
    // 長いひらがなは形態素に切り損ねて読みが崩れるので、打った文字のままでも比べる
    user.normalized === answer.fullReadingKey;
  if (!sameReading) return false;

  const kanjiOf = (value: string) => value.match(/[\p{Script=Han}々]/gu) ?? [];
  const userKanji = kanjiOf(user.normalized);
  const answerKanji = kanjiOf(answer.normalized);
  return isSubsequence(userKanji, answerKanji) || isSubsequence(answerKanji, userKanji);
}

// 助詞の違いは漢字の回答と同じく問わない。助動詞は否定・受身を担うので残す。
function readingWithoutParticles({ tokens }: AnswerAnalysis): string {
  return tokens.filter(token => token.pos !== "助詞").map(tokenReading).join("");
}

function isSubsequence(part: string[], whole: string[]): boolean {
  let matched = 0;
  for (const char of whole) if (char === part[matched]) matched++;
  return matched === part.length;
}

// タイピング中の単純な誤字（1文字の置換・脱字・衍字）を吸収するための編集距離。
// 短い語ほど1文字の違いが別の語になりやすいため、長さに応じて許容量を絞る。
function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prevRow = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const currRow = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      currRow[j] = Math.min(currRow[j - 1] + 1, prevRow[j] + 1, prevRow[j - 1] + cost);
    }
    prevRow = currRow;
  }
  return prevRow[n];
}

function allowedTypoDistance(length: number): number {
  if (length >= 7) return 2;
  if (length >= 3) return 1;
  return 0;
}

function isCloseReading(kana: string, readingKey: string): boolean {
  if (!kana || !readingKey) return false;
  if (kana === readingKey) return true;

  const tolerance = allowedTypoDistance(Math.min(kana.length, readingKey.length));
  if (tolerance === 0) return false;
  if (Math.abs(kana.length - readingKey.length) > tolerance) return false;

  return levenshteinDistance(kana, readingKey) <= tolerance;
}

export interface Term {
  surface: string;
  base: string;
  reading: string;
  pos: string;
}

export function getCoreTermsFromTokens(tokens: IpadicFeatures[]): Term[] {
  const terms = tokens
    .filter(isContentToken)
    .map(token => ({
      surface: normalizeAnswer(token.surface_form),
      base: normalizeAnswer(tokenBase(token)),
      reading: tokenReading(token),
      pos: token.pos,
    }));

  if (terms.length > 0) return terms;

  return unique(tokens.map(token => normalizeAnswer(token.surface_form))).map(term => ({
    surface: term,
    base: term,
    reading: term,
    pos: "unknown",
  }));
}

export interface AnswerAnalysis {
  normalized: string;
  baseKey: string;
  readingKey: string;
  /**
   * 助詞・助動詞も含めた全トークンの読み。readingKey は内容語だけを繋ぐので
   * 「避けられない」が「さけ」になり、ひらがなで「さけられない」と打つと
   * 一致しない。ひらがなのまま答えた回答との完全一致の照合にだけ使う。
   */
  fullReadingKey: string;
  termKeys: string[];
  terms: Term[];
  tokens: IpadicFeatures[];
}

export async function analyzeAnswer(value: string): Promise<AnswerAnalysis> {
  const tokenizer = await getTokenizer();
  const normalized = normalizeAnswer(value);
  const tokens = tokenizer.tokenize(normalizeForMorphology(value));
  const terms = getCoreTermsFromTokens(tokens);
  const baseKey = terms.map(term => term.base).join("");
  const readingKey = terms.map(term => term.reading).join("");
  const fullReadingKey = tokens.map(tokenReading).join("");
  const termKeys = unique(terms.flatMap(term => [term.base, term.reading, term.surface]));

  return {
    normalized,
    baseKey: baseKey || normalized,
    readingKey: readingKey || normalized,
    fullReadingKey: fullReadingKey || normalized,
    termKeys: termKeys.length ? termKeys : [normalized],
    terms,
    tokens,
  };
}

function checkPosViolation(tokens: IpadicFeatures[], partOfSpeech: string | undefined): string | null {
  if (!partOfSpeech || tokens.length === 0) return null;

  if (partOfSpeech === "adjective") {
    const lastToken = tokens[tokens.length - 1];
    const endsWithBareAdverb = lastToken.pos === "副詞";
    const endsWithAdverbialNi = lastToken.pos === "助詞" && lastToken.pos_detail_1 === "副詞化";
    if (endsWithBareAdverb || endsWithAdverbialNi) {
      return "副詞の形（〜に/〜く）ではなく、形容詞の形（〜な/〜い）で答えてください";
    }

    if (
      tokens.length >= 2 &&
      tokens[tokens.length - 2].pos_detail_1 === "形容動詞語幹" &&
      lastToken.surface_form === "に" &&
      lastToken.pos === "助詞"
    ) {
      return "「〜に」は副詞的な使い方です。形容詞として「〜な/〜的な」の形で答えてください";
    }

    const adjTokens = tokens.filter(t => t.pos === "形容詞");
    const hasBaseAdj = adjTokens.some(t => t.conjugated_form === "基本形");
    const hasAdverbialAdj = adjTokens.some(
      t => t.conjugated_form === "連用テ接続" || t.conjugated_form === "連用形",
    );
    if (hasAdverbialAdj && !hasBaseAdj) {
      return "「〜く」は副詞的な形です。形容詞の基本形（〜い/〜な）で答えてください";
    }
  }

  if (partOfSpeech === "verb") {
    const hasVerb = tokens.some(t => t.pos === "動詞");
    if (!hasVerb && tokens.some(t => t.pos === "名詞" || t.pos === "形容詞")) {
      return "動詞の形（〜する/〜る/〜う）で答えましょう";
    }
  }

  return null;
}

function getSynonymIndex(): Map<string, Set<number>> {
  if (synonymIndex) return synonymIndex;

  synonymIndex = new Map();
  SYNONYM_GROUPS.forEach((group, groupIndex) => {
    for (const word of group) {
      const key = normalizeAnswer(word);
      if (!key) continue;
      const ids = synonymIndex!.get(key) ?? new Set();
      ids.add(groupIndex);
      synonymIndex!.set(key, ids);
    }
  });

  return synonymIndex;
}

function hasSharedSynonym(leftKeys: string[], rightKeys: string[]): boolean {
  const index = getSynonymIndex();
  const leftGroupIds = new Set<number>();

  for (const key of leftKeys) {
    for (const groupId of index.get(key) ?? []) leftGroupIds.add(groupId);
  }

  if (leftGroupIds.size === 0) return false;

  for (const key of rightKeys) {
    for (const groupId of index.get(key) ?? []) {
      if (leftGroupIds.has(groupId)) return true;
    }
  }

  return false;
}

function isAlternativeMatch(userAnalysis: AnswerAnalysis, answerAnalysis: AnswerAnalysis): boolean {
  if (userAnalysis.baseKey === answerAnalysis.baseKey) return true;
  if (isKanaOnly(userAnalysis.normalized) && isCloseReading(userAnalysis.normalized, answerAnalysis.readingKey)) return true;
  if (isKanaOnly(answerAnalysis.normalized) && isCloseReading(answerAnalysis.normalized, userAnalysis.readingKey)) return true;
  // かな書きの照合は打ち間違いを許容しない。助動詞まで含むので、1文字差で
  // 「さけられる」と「さけられない」のように否定が入れ替わってしまう。
  if (isKanaSpellingVariant(userAnalysis, answerAnalysis)) return true;

  const userKeys = unique([
    userAnalysis.normalized,
    userAnalysis.baseKey,
    userAnalysis.readingKey,
    ...userAnalysis.termKeys,
  ]);
  const answerKeys = unique([
    answerAnalysis.normalized,
    answerAnalysis.baseKey,
    answerAnalysis.readingKey,
    ...answerAnalysis.termKeys,
  ]);

  return hasSharedSynonym(userKeys, answerKeys);
}

export interface EvaluateAnswerProps {
  input: string;
  answers: string[];
  partOfSpeech?: string;
}

export interface EvaluateAnswerResult {
  status: "exact" | "alternative" | "wrong";
  normalizedInput: string;
  normalizedAnswers: string[];
  matchedAnswer?: string;
  userCore?: string;
  answerCore?: string;
  posViolation?: string | null;
}

export async function evaluateAnswer({ input, answers, partOfSpeech }: EvaluateAnswerProps): Promise<EvaluateAnswerResult> {
  const safeAnswers = Array.isArray(answers) ? answers : [];
  const normalizedInput = normalizeAnswer(input);
  const normalizedAnswers = safeAnswers.map(normalizeAnswer);

  if (!normalizedInput || safeAnswers.length === 0) {
    return { status: "wrong", normalizedInput, normalizedAnswers };
  }

  if (normalizedAnswers.includes(normalizedInput)) {
    return { status: "exact", normalizedInput, normalizedAnswers };
  }

  const userAnalysis = await analyzeAnswer(input);
  const answerAnalyses = await Promise.all(safeAnswers.map(analyzeAnswer));
  const matchedAnswerIndex = answerAnalyses.findIndex(answerAnalysis =>
    isAlternativeMatch(userAnalysis, answerAnalysis),
  );

  if (matchedAnswerIndex >= 0) {
    return {
      status: "alternative",
      normalizedInput,
      normalizedAnswers,
      matchedAnswer: safeAnswers[matchedAnswerIndex],
      userCore: userAnalysis.baseKey,
      answerCore: answerAnalyses[matchedAnswerIndex].baseKey,
    };
  }

  const posViolation = checkPosViolation(userAnalysis.tokens, partOfSpeech);
  return { status: "wrong", normalizedInput, normalizedAnswers, posViolation };
}
