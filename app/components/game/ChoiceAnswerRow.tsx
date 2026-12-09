"use client";

import { useEffect, useRef, useState } from "react";
import { CHOICE_REVEAL_DELAY_MS } from "@/lib/choiceQuestion";
import { GradeOutcome } from "@/lib/types";

export interface ChoiceAnswerRowProps {
  /** 4択の選択肢（lib/choiceQuestion.ts の buildChoices） */
  choices: string[];
  /** 選んだ訳語。確定前は使わない */
  chosen: string;
  /** いま答えるべき設問か。立った瞬間に設問を出したことにする（読み上げ・採掘の割り当て） */
  active: boolean;
  committed: boolean;
  outcome: GradeOutcome | null;
  onChoose: (choice: string) => void;
  /** 設問が出た瞬間に呼ぶ（記述式の回答欄にカーソルが入ったときと同じ扱い） */
  onActivate?: () => void;
}

/**
 * 4択の回答行（CLAUDE.md「4択モード」）。スマホで量をこなすための補助。
 *
 * - キーボードを出さないので、満員電車でも片手の親指で答えられる
 * - 単語を先に見せ、選択肢は少し遅れて自動で出す（CHOICE_REVEAL_DELAY_MS）。
 *   その間に頭の中で思い出させる。押すものは無く、待ちを足すものでもない
 * - 選んだ瞬間に答え合わせが返る。選んだ欄の枠色と◯✕、正解の欄の色だけで見せる
 * - 行の高さは出る前・出た後・答え合わせの後で変えない（下の欄を動かさない）
 * - PC では数字キー 1〜4 でも選べる
 */
export default function ChoiceAnswerRow({
  choices,
  chosen,
  active,
  committed,
  outcome,
  onChoose,
  onActivate,
}: ChoiceAnswerRowProps) {
  const [shown, setShown] = useState<boolean>(committed);
  const onActivateRef = useRef(onActivate);
  useEffect(() => {
    onActivateRef.current = onActivate;
  }, [onActivate]);

  // 答えるべき設問になった瞬間に「出した」ことにし、少し置いて選択肢を出す
  useEffect(() => {
    if (!active || committed) return undefined;
    onActivateRef.current?.();
    const timer = window.setTimeout(() => setShown(true), CHOICE_REVEAL_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [active, committed]);

  const visible = shown || committed;

  // 数字キー 1〜4 で選ぶ（PC）。入力欄に打っているあいだは拾わない
  useEffect(() => {
    if (!active || committed || !visible) return undefined;
    const handler = (e: KeyboardEvent) => {
      if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const index = Number(e.key) - 1;
      if (!Number.isInteger(index) || index < 0 || index >= choices.length) return;
      e.preventDefault();
      onChoose(choices[index]);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [active, committed, visible, choices, onChoose]);

  const revealed = committed && outcome !== null;
  const correctSet = new Set(outcome?.normalizedAnswers ?? []);

  return (
    <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="訳語を選ぶ">
      {choices.map((choice, index) => {
        const isChosen = revealed && choice === chosen;
        const isAnswer = revealed && correctSet.has(choice);
        const stateClass = !revealed
          ? ""
          : isAnswer
            ? "answer-field-correct"
            : isChosen
              ? "answer-field-incorrect"
              : "";
        const opacity = !visible
          ? "opacity-0"
          : revealed && !isAnswer && !isChosen
            ? "opacity-50"
            : "opacity-100";
        return (
          <button
            key={`${index}-${choice}`}
            type="button"
            disabled={!visible || committed}
            onClick={() => onChoose(choice)}
            className={`answer-field relative flex min-h-11 items-center rounded-lg px-3 py-2 text-left text-sm leading-snug transition-opacity duration-150 ${stateClass} ${opacity}`}
          >
            <span className="line-clamp-2 pr-4">{choice}</span>
            {isChosen && (
              <span
                aria-hidden
                className={`absolute inset-y-0 right-2 flex items-center text-sm ${
                  outcome?.correct ? "text-positive" : "text-negative"
                }`}
              >
                {outcome?.correct ? "◯" : "✕"}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
