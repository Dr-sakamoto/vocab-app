import { GoogleGenerativeAI } from "@google/generative-ai";

// =====================================================
// 字幕の文脈に合わせた訳語（YouTube 拡張機能用）。
//
// 辞書を機械的に引くと、多義語や品詞違いで字幕に合わない訳が出る
// （rebelled に名詞の「反逆者」など）。字幕の1行と、訳を添えたい語を
// まとめて渡し、その文の中での意味の訳語を1つずつ返させる。
//
// 訳は字幕に出た形のまま（rebelled → 反抗した）。見出しの形（反抗する）にすると、
// 学習者は「rebel の過去形」と自分で組み立て直す必要があり、字幕を追う速さに間に合わない。
//
// 字幕の本文はその場で訳すためだけに使い、保存しない。
// AI の不調は null で表し、呼び出し側は辞書の訳のまま表示を続ける。
// =====================================================

const AI_MODEL = "gemini-2.5-flash";
export const GLOSS_TIMEOUT_MS = 15_000;

export const MAX_LINES = 30;
export const MAX_LINE_LENGTH = 300;
export const MAX_WORDS_PER_LINE = 12;
export const MAX_WORD_LENGTH = 60;
/** 返す訳語の最大文字数（字幕の上に一瞬で読める長さ） */
export const MAX_GLOSS_LENGTH = 12;

export interface GlossLine {
  /** 字幕の1行 */
  text: string;
  /** 訳を添えたい語（字幕に出た形。熟語も可） */
  words: string[];
}

/** リクエストを検証して整える。受け付けられなければ null */
export function parseGlossRequest(body: unknown): GlossLine[] | null {
  const lines = (body as { lines?: unknown })?.lines;
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > MAX_LINES) return null;
  const out: GlossLine[] = [];
  for (const line of lines) {
    const text = (line as { text?: unknown })?.text;
    const words = (line as { words?: unknown })?.words;
    if (typeof text !== "string" || !text.trim() || text.length > MAX_LINE_LENGTH) return null;
    if (!Array.isArray(words) || words.length === 0 || words.length > MAX_WORDS_PER_LINE) return null;
    if (!words.every((w) => typeof w === "string" && w.trim() && w.length <= MAX_WORD_LENGTH)) {
      return null;
    }
    out.push({ text, words: words as string[] });
  }
  return out;
}

export function buildGlossPrompt(lines: GlossLine[]): string {
  const input = lines.map((line, i) => ({ id: i, text: line.text, words: line.words }));
  return `英語の動画字幕を見ている日本人学習者のために、字幕の中の指定した語に日本語訳を添えます。
各字幕（text）について、words に挙げた語がその文の中で使われている意味の日本語訳を、1語につき1つ答えてください。

- その文脈での意味に合う訳を選ぶ（多義語・品詞に注意）
- 字幕に出た形そのものを訳す。過去形・過去分詞・進行形・比較級などは、その形の意味まで訳に含める
  （rebelled → 反抗した、taken → 取られた、running → 走っている、broken → 壊れた、better → より良い）。
  元の形を知らなくても訳だけで意味が分かるようにする
- ${MAX_GLOSS_LENGTH}文字以内。説明や括弧書きは付けない
- 人名・地名・団体名・作品名などの固有名詞は空文字 ""。字幕は小文字だけのこともあるので、文脈から判断する
  （一般の単語と同じつづりでも、人名の Frank・Rose、地名の Reading などは固有名詞として空文字）

入力:
${JSON.stringify(input)}

次の形の JSON だけを返してください。glosses[i] は入力の id=i の字幕の words と同じ順・同じ数です。
{"glosses": [["訳", "訳"], ["訳"]]}`;
}

/**
 * モデルの応答から訳語を取り出す。入力と形が合わない字幕・語は空文字にする。
 * 応答全体が解析できなければ null。
 */
export function parseGlossResponse(rawText: unknown, lines: GlossLine[]): string[][] | null {
  if (typeof rawText !== "string") return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const embedded = rawText.match(/\{[\s\S]*\}/);
    if (!embedded) return null;
    try {
      parsed = JSON.parse(embedded[0]);
    } catch {
      return null;
    }
  }
  const glosses = (parsed as { glosses?: unknown })?.glosses;
  if (!Array.isArray(glosses)) return null;
  return lines.map((line, i) => {
    const row = Array.isArray(glosses[i]) ? (glosses[i] as unknown[]) : [];
    return line.words.map((_, j) => cleanGloss(row[j]));
  });
}

function cleanGloss(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/[（(][^）)]*[）)]/g, "").trim();
  return text.length > MAX_GLOSS_LENGTH ? text.slice(0, MAX_GLOSS_LENGTH) : text;
}

export function isContextGlossConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

let cachedClient: GoogleGenerativeAI | null = null;

/** AI に文脈訳を付けさせる。未設定・通信失敗・タイムアウト・応答不正は null */
export async function glossWithAi(
  lines: GlossLine[],
  timeoutMs: number = GLOSS_TIMEOUT_MS,
): Promise<string[][] | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  cachedClient ??= new GoogleGenerativeAI(apiKey);
  try {
    const model = cachedClient.getGenerativeModel({
      model: AI_MODEL,
      generationConfig: { temperature: 0, responseMimeType: "application/json" },
    });
    const result = await model.generateContent(buildGlossPrompt(lines), { timeout: timeoutMs });
    return parseGlossResponse(result.response.text(), lines);
  } catch (error) {
    console.error("context gloss failed", error);
    return null;
  }
}
