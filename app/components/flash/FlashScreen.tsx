"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import ModeTabs, { LockedModes, StudyMode } from "../ModeTabs";
import { speakEnglishWord, stopSpeaking } from "@/lib/speech";
import {
  filterMistakeIndices,
  filterNewIndices,
  createFlashProgress,
  advanceFlashProgress,
  toStoredFlashProgress,
  fromStoredFlashProgress,
  FlashProgress,
  StoredFlashProgress,
} from "@/lib/flashWeight";
import { FLASH, STORAGE_KEYS } from "@/lib/constants";
import storage from "@/lib/storage";
import { VocabItem, WordStat, PoolTier } from "@/lib/types";
import { getPromptPhrase } from "@/lib/vocab/phrase";
import { WeeklyGoalStatus } from "@/lib/weeklyGoal";
import WeeklyGoalBadge from "../WeeklyGoalBadge";
import { schemeColor } from "@/lib/schemeColor";

export interface FlashScreenProps {
  vocabItems: VocabItem[];
  stats: WordStat[];
  /** 解放済みの語（VOCAB_ITEMS の添字）。出題側と同じ配列を受け取り、ここから絞り込む */
  unlockedIndices: number[];
  totalWords: number;
  tier: PoolTier;
  weeklyGoal: WeeklyGoalStatus;
  speedSeconds: number;
  mode: StudyMode;
  /** true の場合、よく間違える語（苦手語）だけに絞って出題する */
  mistakeOnly?: boolean;
  /** mistakeOnly時の出題範囲。wrong数がこの値以上の語を対象にする */
  mistakeThreshold?: number;
  /**
   * 直前のセットで落とした語（VOCAB_ITEMS の添字）。渡されたときは苦手度の
   * しきい値ではなく、この語だけを流す（結果発表の「フラッシュで流す」から）。
   * 一時的な復習なので、苦手フラッシュの続きの位置は上書きしない。
   */
  focusIndices?: number[] | null;
  onModeChange: (mode: StudyMode) => void;
  /** 施設を建てるまで使えないモード */
  lockedModes?: LockedModes;
  onOpenSettings: () => void;
}

/**
 * 高速フラッシュ表示。訳＋単語を固定ペースで自動送りする（インプット専用、採点なし）。
 * 解放済みプール（tier）限定。新規の永続データは持たない。
 *
 * 出題範囲はモードで役割を分ける。
 *   通常フラッシュ … まだ一度も答えていない語（未挑戦）だけ
 *   苦手フラッシュ … 何度も落としてまだ定着し直していない語だけ
 * 既に答えたことのある語の復習はテスト側（getQuestionWeight）が担うので、
 * フラッシュで全プールを流すと「もう知っている語」を眺める時間が大半になる。
 * 通常フラッシュを初見の語に寄せることで、1周の情報量を最大にする。
 *
 * 表示は「日本語 → 英語」の順で、日本語を最大に置く。読み上げが英語なので、
 * 耳が英語・目が日本語と役割を分けたほうが1コマあたりの情報量が増える。
 * 品詞は出さない（英語と訳を同時に見せている以上、意味の曖昧さがない）。
 */
export default function FlashScreen({
  vocabItems,
  stats,
  unlockedIndices,
  totalWords,
  tier,
  weeklyGoal,
  speedSeconds,
  mode,
  mistakeOnly = false,
  mistakeThreshold = FLASH.MISTAKE_THRESHOLD_DEFAULT,
  focusIndices = null,
  onModeChange,
  lockedModes,
  onOpenSettings,
}: FlashScreenProps) {
  // filter系は毎回新しい配列を返すため、useMemo で参照を安定させる。
  // そうしないと下の poolSnapshot 比較が毎レンダー不一致になり無限ループする。
  const isFocused = focusIndices !== null && focusIndices.length > 0;
  const candidates = useMemo(
    () =>
      isFocused
        ? focusIndices
        : mistakeOnly
          ? filterMistakeIndices(unlockedIndices, stats, mistakeThreshold)
          : filterNewIndices(unlockedIndices, stats),
    [isFocused, focusIndices, mistakeOnly, unlockedIndices, stats, mistakeThreshold],
  );

  // プール内で何語ユニークに見たか、プールを何周したかもまとめて追跡する。
  // 前回終了時の続きから再開できるよう、localStorage に保存した進行状態があれば復元する。
  const [progress, setProgress] = useState<FlashProgress>(() => {
    if (isFocused) return createFlashProgress(candidates, stats);
    const stored = storage.get<StoredFlashProgress | null>(STORAGE_KEYS.FLASH_PROGRESS, null);
    return (
      fromStoredFlashProgress(stored, candidates, mistakeOnly) ?? createFlashProgress(candidates, stats)
    );
  });
  const { index, seen: seenIndices, lap, step } = progress;
  const [isPaused, setIsPaused] = useState<boolean>(false);

  useEffect(() => {
    if (candidates.length === 0 || isFocused) return;
    storage.set(STORAGE_KEYS.FLASH_PROGRESS, toStoredFlashProgress(progress, mistakeOnly));
  }, [progress, mistakeOnly, candidates.length, isFocused]);

  // 解放プール自体が変わったら（レベルアップ等）周回カウントをやり直す
  const [poolSnapshot, setPoolSnapshot] = useState(candidates);
  if (candidates !== poolSnapshot) {
    setPoolSnapshot(candidates);
    setProgress((prev) => ({
      index: prev.index,
      seen: new Set([prev.index]),
      lap: 1,
      step: prev.step + 1,
    }));
  }

  // step を依存に入れることで、候補が1語しかなく index が変わらない場合でも
  // 毎コマ必ずタイマーを張り直す（張り直さないと1コマで自動送りが止まる）。
  useEffect(() => {
    if (isPaused || candidates.length === 0) return undefined;
    const timer = window.setTimeout(() => {
      setProgress((prev) => advanceFlashProgress(prev, candidates, stats));
    }, speedSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [step, isPaused, candidates, stats, speedSeconds]);

  const q = candidates.length > 0 ? vocabItems[index] : undefined;

  // 出題と同じく、句動詞は目的語まで含めて読み上げる
  const phrase = q ? getPromptPhrase(q) : undefined;
  const spokenText = q ? (phrase ? `${q.target} ${phrase}` : q.target) : "";

  useEffect(() => {
    if (!spokenText) return undefined;
    speakEnglishWord(spokenText);
    return () => stopSpeaking();
  }, [index, spokenText]);

  return (
    <div className="quiz-shell app-shell relative flex h-dvh flex-col overflow-hidden">
      <div className="relative z-10 mx-auto flex h-full w-full max-w-2xl flex-col p-3">
        <header className="shrink-0">
          <div className="mb-1.5 flex justify-start">
            <ModeTabs mode={mode} onChange={onModeChange} locked={lockedModes} />
          </div>
          <div className="flex items-center justify-between gap-3 text-xs text-ink-3">
            <div className="flex items-center gap-3">
              <WeeklyGoalBadge status={weeklyGoal} />
            </div>
            <div className="flex items-center gap-3">
              <span className="tabular-nums" style={{ color: schemeColor(tier) }}>
                {tier.label}
              </span>
              <span className="tabular-nums">
                {unlockedIndices.length} / {totalWords} 語
              </span>
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="設定を開く"
                className="flex h-7 w-7 items-center justify-center rounded-md text-ink-3 transition hover:bg-surface-1 hover:text-ink-2"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
                </svg>
              </button>
            </div>
          </div>
          <p className="mt-1.5 text-xs text-ink-3">
            {isFocused ? (
              <>
                このセットで落とした{" "}
                <span className="tabular-nums">{candidates.length}</span> 語を流している
              </>
            ) : mistakeOnly ? (
              <>
                苦手度: {mistakeThreshold}回以上間違えて未定着の語が対象・該当{" "}
                <span className="tabular-nums">{candidates.length}</span> 語
              </>
            ) : (
              <>
                まだ一度も答えていない語が対象・残り{" "}
                <span className="tabular-nums">{candidates.length}</span> 語
              </>
            )}
          </p>
        </header>

        <main className="mt-3 flex min-h-0 flex-1 flex-col items-center justify-center">
          {q ? (
            <>
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                aria-label={isPaused ? "再開する" : "一時停止する"}
                className="w-full"
              >
                <div className="prompt-card relative px-5 py-8 text-center sm:py-12">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={index}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <div className="break-words text-3xl leading-tight text-ink-1 sm:text-5xl">
                        {q.answers[0]}
                      </div>
                      <div className="mt-3 break-words font-word text-xl tracking-[0.01em] text-ink-2 sm:text-3xl">
                        {q.target}
                        {phrase && (
                          <span className="ml-2 inline-block text-sm text-ink-3 sm:text-lg">
                            [{phrase}]
                          </span>
                        )}
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </button>

              <div className="gauge-track mt-3 h-1 w-full max-w-xs overflow-hidden rounded-full">
                <div
                  key={step}
                  className="h-full bg-accent"
                  style={{
                    animation: isPaused ? "none" : `flash-progress ${speedSeconds}s linear forwards`,
                  }}
                />
              </div>

              <p className="mt-2 text-xs text-ink-3">
                {isPaused
                  ? "一時停止中（タップで再開）"
                  : `見た単語 ${seenIndices.size} / ${candidates.length} 語・プール内${lap}周目（タップで一時停止）`}
              </p>
            </>
          ) : (
            <div className="prompt-card px-5 py-8 text-center sm:py-12">
              {mistakeOnly ? (
                <>
                  <p className="text-ink-2">
                    {mistakeThreshold}回以上間違えて、まだ定着していない単語はありません。
                  </p>
                  <p className="mt-2 text-xs text-ink-3">
                    テストを進めるか、設定で苦手度を下げると対象が増えます。
                  </p>
                </>
              ) : (
                <>
                  <p className="text-ink-2">解放済みの単語はすべて一度は答えています。</p>
                  <p className="mt-2 text-xs text-ink-3">
                    テストで正答率80%以上を出すと新しい単語が解放されます。復習は苦手フラッシュへ。
                  </p>
                </>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
