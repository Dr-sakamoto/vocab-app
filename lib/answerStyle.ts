/**
 * 回答の形（記述式／4択）の切り替え。既定は記述式（CLAUDE.md「4択モード」）。
 * 4択は自分で選んで入るモードで、出題画面のヘッダーからいつでも切り替えられる。
 */
import storage from "./storage";

export type AnswerStyle = "typing" | "choice";

export const DEFAULT_ANSWER_STYLE: AnswerStyle = "typing";

const KEY = "vocab-answer-style";

/** 保存値を検証して読む。壊れていれば既定（記述式） */
export function normalizeAnswerStyle(raw: unknown): AnswerStyle {
  return raw === "choice" ? "choice" : DEFAULT_ANSWER_STYLE;
}

export function loadAnswerStyle(): AnswerStyle {
  return normalizeAnswerStyle(storage.get<unknown>(KEY, null));
}

export function saveAnswerStyle(style: AnswerStyle): void {
  storage.set(KEY, style);
}
