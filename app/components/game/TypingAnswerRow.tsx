"use client";

import { KeyboardEvent, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { GradeOutcome } from "@/lib/types";
import type { Confusable, ConfusableRelation } from "@/lib/vocab/confusables";

const CONFUSABLE_LABELS: Record<ConfusableRelation, string> = {
  form: "形が似た語",
  meaning: "意味が近い語",
  opposite: "反対の語",
};

/** 窓送りのコンベアアニメーション（QuizSheet の 0.26 秒）が落ち着くまで待つ */
const KEEP_IN_VIEW_DELAY_MS = 350;
const KEEP_IN_VIEW_MARGIN_PX = 8;

/**
 * 回答中の欄が答案の表示枠（`data-quiz-viewport`）の下に隠れないよう、
 * 必要なぶんだけ枠を送る。窓の3問が画面に収まる背の高い画面では何も動かず、
 * キーボードで縦が詰まった小さい画面でだけ、回答中の欄が見える位置まで送る。
 * 余白ができれば上へ戻すので、上の答え合わせはできるだけ見えたままになる。
 * 利用者が自分でスクロールすることはない（枠は overflow-hidden のまま）。
 *
 * 4択の行（ChoiceAnswerRow）も使う。石板が高く3枚が収まらない画面で回答中の行を見せる。
 * `stillCurrent` が false を返したら（待つあいだに次の設問へ移った）何もしない。
 * 戻り値で予約を取り消せる。
 */
export function keepInView(
  input: HTMLElement,
  stillCurrent: () => boolean = () => document.activeElement === input,
): () => void {
  const timer = window.setTimeout(() => {
    const viewport = input.closest<HTMLElement>("[data-quiz-viewport]");
    if (!viewport || !input.isConnected || !stillCurrent()) return;
    const overflow =
      input.getBoundingClientRect().bottom +
      KEEP_IN_VIEW_MARGIN_PX -
      viewport.getBoundingClientRect().bottom;
    const target = Math.max(0, viewport.scrollTop + overflow);
    if (Math.abs(target - viewport.scrollTop) >= 1) {
      viewport.scrollTo({ top: target, behavior: "smooth" });
    }
  }, KEEP_IN_VIEW_DELAY_MS);
  return () => window.clearTimeout(timer);
}

export interface TypingAnswerRowProps {
  inputRef?: (element: HTMLInputElement | null) => void;
  input: string;
  onInputChange: (value: string) => void;
  /** 回答を確定して次の設問へ。Enter と右端のボタンから呼ぶ */
  onSubmit: () => void;
  onFocus?: () => void;
  onCompositionStart: () => void;
  onCompositionEnd: () => void;
  /** IME変換中か。変換確定のEnterで設問を送ってしまわないための保険 */
  isComposing: boolean;
  /** 回答を確定済みか。採点が返るまで（＝revealed になるまで）は結果を出さない */
  committed: boolean;
  /** 採点が返ってきたら true。ここで初めてこの設問の正誤を見せる（随時採点） */
  revealed: boolean;
  /** 採点結果。revealed が false のあいだは使わない */
  outcome: GradeOutcome | null;
  /**
   * 描かれた時点でカーソルを置くか。いま答えるべき設問の欄にだけ立てる。
   * 進捗ページやフラッシュから戻って答案が描き直されたとき、もう一度
   * タップしなくてもそのまま打ち始められるようにする。
   */
  autoFocus?: boolean;
  /**
   * 不正解のとき、正解の訳語の下に添える紛らわしい語（lib/vocab/confusables.ts）。
   * 結果発表でだけ渡す。出題中に読ませる行を増やすと手が止まる
   */
  confusable?: Confusable | null;
}

/**
 * タイピング回答行。日本語IMEで自由記述し、Enter（または右端の⏎）で確定して
 * 次の設問へ移る。確定した回答はその場で裏の採点へ回り、採点が返り次第
 * その場で正誤を見せる（随時採点）。
 *
 * 採点の往復を待たせないのは表示のタイミングであって操作ではない——
 * 確定した瞬間に次の設問へ進めるので、往復は次の設問を打つ時間と重なって
 * 消える。確定してから採点が返るまでの一瞬だけ、送信ボタンの位置に
 * スピナーを出す（committed && !revealed）。
 *
 * 配色の方針:
 * - 送信ボタンは「押せる状態」になって初めて操作色になる。彩度で状態を表し、
 *   何もしていない間は画面から色を消しておく。
 * - 正誤は回答欄自体の枠色・地色で表す。カードを別途足さない
 *   （10問中ほとんどを占める正解のときに何も増えないようにするため）。
 * - 不正解時だけ、覚えるべき正解の訳語を欄の下に1行添える。赤ではなく
 *   最高コントラストの文字色で出す。赤い文字は地に対する実効コントラストが
 *   落ち、いちばん読ませたいものがいちばん読みにくくなる。赤は欄の枠と
 *   アイコンだけに使う。
 */
export default function TypingAnswerRow({
  inputRef,
  input,
  onInputChange,
  onSubmit,
  onFocus,
  onCompositionStart,
  onCompositionEnd,
  isComposing,
  committed,
  revealed,
  outcome,
  autoFocus = false,
  confusable = null,
}: TypingAnswerRowProps) {
  const ownRef = useRef<HTMLInputElement | null>(null);
  const setRefs = (element: HTMLInputElement | null) => {
    ownRef.current = element;
    inputRef?.(element);
  };

  // 描かれたときに一度だけ。preventScroll は窓送りのアニメーションと
  // ブラウザのスクロール調整がぶつからないようにするため（advanceWindow と同じ）
  const autoFocusOnMount = useRef(autoFocus);
  useEffect(() => {
    if (autoFocusOnMount.current) ownRef.current?.focus({ preventScroll: true });
  }, []);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    // IMEの変換確定のEnterでは設問を送らない（打ち終える前に飛んでしまう）
    if (isComposing || e.nativeEvent.isComposing) return;
    e.preventDefault();
    onSubmit();
  };

  const isCorrect = outcome?.correct ?? false;
  const isBlank = outcome?.status === "blank";
  const fieldStateClass = !revealed
    ? ""
    : isCorrect
      ? "answer-field-correct"
      : "answer-field-incorrect";

  return (
    <>
      <div className="relative">
        <input
          ref={setRefs}
          data-quiz-answer
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onCompositionStart={onCompositionStart}
          onCompositionEnd={onCompositionEnd}
          onFocus={(e) => {
            keepInView(e.currentTarget);
            onFocus?.();
          }}
          readOnly={revealed}
          placeholder={revealed ? "未回答" : "日本語訳（ひらがなOK）"}
          aria-label="日本語訳を入力してください"
          // 狭い画面では案内文（placeholder）だけを小さくして、石板の幅に収める。
          // 入力した文字は 16px のまま（iOS で入力欄にズームさせない）
          className={`answer-field w-full rounded-lg py-3 pl-3 text-base outline-none placeholder:text-sm max-[359px]:placeholder:text-xs sm:pl-4 sm:placeholder:text-base ${fieldStateClass} ${
            revealed ? "pr-10" : "pr-14"
          }`}
        />
        {!revealed && committed && (
          /* 確定はしたが採点がまだ返っていない一瞬だけ出す。
             押すものが無い（送信ボタンは意味を失っている）ので割り込みにはならない */
          <span className="absolute inset-y-1.5 right-1.5 flex w-11 items-center justify-center text-ink-3">
            <span className="ios-spinner" aria-hidden="true">
              {Array.from({ length: 12 }).map((_, i) => (
                <span
                  key={i}
                  className="ios-spinner-bar"
                  style={{
                    transform: `rotate(${i * 30}deg)`,
                    animationDelay: `${-((12 - i) % 12) / 12}s`,
                  }}
                />
              ))}
            </span>
          </span>
        )}
        {!revealed && !committed && (
          <button
            type="button"
            onClick={onSubmit}
            aria-label="回答を確定して次の問題へ"
            className={`absolute inset-y-1.5 right-1.5 flex w-11 items-center justify-center rounded-md transition-colors ${
              input.trim().length > 0 ? "btn-accent" : "text-ink-3"
            }`}
          >
            {/* 確定: ⏎（リターンキー） */}
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M20 5v6a3 3 0 0 1-3 3H5" />
              <path d="m9 9-5 5 5 5" />
            </svg>
          </button>
        )}
        {revealed && outcome && (
          <span
            aria-hidden
            className={`absolute inset-y-0 right-3 flex items-center text-base ${
              isCorrect ? "text-positive" : "text-negative"
            }`}
          >
            {isCorrect ? "◯" : isBlank ? "−" : "✕"}
          </span>
        )}
      </div>

      {revealed && outcome && !isCorrect && (
        /* 不正解のときだけ、欄の下に正解の訳語を1行添える。
           覚えるべき語なので、この面の上で 14.4:1 を確保している ink-1 で出す。 */
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="mt-1.5 px-1"
        >
          <div className="text-base leading-snug text-ink-1">
            {outcome.normalizedAnswers.join(" / ")}
          </div>
          {outcome.posViolation && (
            <div className="mt-0.5 text-xs text-ink-3">{outcome.posViolation}</div>
          )}
          {outcome.aiFeedback && (
            <div className="mt-0.5 text-xs text-ink-3">{outcome.aiFeedback}</div>
          )}
          {confusable && (
            <div className="mt-1 text-xs text-ink-3">
              {CONFUSABLE_LABELS[confusable.relation]}
              <span className="ml-1.5 text-sm text-ink-2">{confusable.word}</span>
              <span className="ml-1.5">{confusable.meaning}</span>
            </div>
          )}
        </motion.div>
      )}
    </>
  );
}
