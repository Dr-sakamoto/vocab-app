"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import InlineResult, { RetentionSummary } from "../InlineResult";
import QuizSheet, { QuizSheetProps } from "./QuizSheet";
import DayStartBanner from "./DayStartBanner";
import LearningBadge from "./LearningBadge";
import { MinePanel, MineAudio, MineColumn, MineView, MineWorld, MINE_COLUMN_PX, layerVars } from "./Mine";
import { PlayEvaluation, PoolTier } from "@/lib/types";
import { WeeklyGoalStatus } from "@/lib/weeklyGoal";
import type { AnswerStyle } from "@/lib/answerStyle";
import type { StudyMode } from "@/lib/miniTest";

export interface StudyScreenProps {
  phase: "quiz" | "result";
  /** 回答の形（記述式／4択）。ヘッダーの切り替えからいつでも変えられる */
  answerStyle: AnswerStyle;
  onAnswerStyleChange: (style: AnswerStyle) => void;
  /** 出題の流れ（流し続ける／小テスト）。ヘッダーの切り替えから変えられる */
  studyMode: StudyMode;
  onStudyModeChange: (mode: StudyMode) => void;
  /** 小テストを開く施設の名前（まだ建てていなければ。建てていれば null） */
  miniLockedBy: string | null;
  /** 小テストのいまのループ（セットか確認テスト）と、まだ正解していない語の数 */
  miniStatus: { label: string; remaining: number; total: number } | null;
  /** ヘッダーに出す学習の進み具合 */
  status: {
    /** 確定済みの回答数。出題中は正解数を出さない（結果発表まで伏せる） */
    answered: number;
    /** このセットの問題数 */
    setSize: number;
    /** 結果発表でだけ使う正解数 */
    score: number;
    /** 保存した記録を読み終えたか（1日の最初のバナーを、古い値で出さないため） */
    ready: boolean;
    weeklyGoal: WeeklyGoalStatus;
    /** 今日解き終えたセット数と、1日の目標セット数 */
    todaySets: number;
    dailyGoal: number;
    /** 実際に出題対象となっている語数（解放カウンタではなくプールの実数） */
    unlockedWordCount: number;
    totalWords: number;
    tier: PoolTier;
  };
  sheet: QuizSheetProps;
  /** 全問確定して、まだ返ってきていない採点を待っている状態 */
  isGrading: boolean;
  /** 採掘（出題中は保留ランプだけ、結果発表で保留を消化して掘る） */
  mine: MineView;
  result: {
    evaluation: PlayEvaluation | null;
    unlockedThisRun: number;
    /** 定着ドーナツの中身。セット終了後の定着語数と、その増減 */
    retention: RetentionSummary;
    /** 復習する誤答が無いときだけ自動で次のセットへ流す */
    autoContinue: boolean;
    /** 締めたセットの所要時間と、今日の学習時間の合計（ミリ秒） */
    setDurationMs: number;
    todayStudyMs: number;
    /** 試験日まであと何日。未設定なら null */
    examDaysLeft: number | null;
    /** このセットでちょうど今日の目標に届いた */
    goalJustReached: boolean;
    onContinue: () => void;
  };
  onOpenSettings: () => void;
  /** 施設・経済がオフのときは集落への入口を隠す */
  economyEnabled: boolean;
  /**
   * 集落の入口に点を付ける合図（lib/villageGoal.ts）。建てられる物があるか（buildable）と、
   * ドリルの回収分が上限までたまる時刻（drillsFullAt。過ぎたら点を付ける）
   */
  villageNews: { buildable: boolean; drillsFullAt: number | null };
}

/**
 * 時刻 at を過ぎたら true になる。at までタイマーを1本だけ置く（毎分の見回りはしない）。
 * 過ぎた at を覚えておき、at が変われば（回収して数え直した）また false に戻る
 */
function usePassed(at: number | null): boolean {
  const [firedFor, setFiredFor] = useState<number | null>(null);
  useEffect(() => {
    if (at === null) return;
    // setTimeout の上限（約24.8日）で丸める。早く起きたら何もしない（at が変われば作り直される）
    const wait = Math.max(0, Math.min(at - Date.now(), 2 ** 31 - 1));
    const id = setTimeout(() => {
      if (Date.now() >= at) setFiredFor(at);
    }, wait);
    return () => clearTimeout(id);
  }, [at]);
  return at !== null && firedFor === at;
}

/**
 * 単一画面の学習スクリーン。
 *
 * 画面遷移を持たず、10問の小テストとそのリザルトが問題ウィンドウの中身だけ
 * 入れ替わって見える（連続プレイのフロー状態を切らさない）。
 * 出題中の答案は常に窓の3問（上＝採点中／採点済み、下のほう＝回答中）で、
 * 1画面に収まってスクロールしない。
 * 回答は既定でタイピング（記述式）。日本語IMEで自由記述し、
 * 完全一致で拾えない表記ゆれはAI判定に回す。スマホで打てない場面のために、
 * ヘッダーの切り替えで4択にもできる（CLAUDE.md「4択モード」。定着には数えない）。採点は回答の確定ごとに裏で走り、
 * 正誤は設問ごとに採点が返り次第見せる（随時採点）。
 */
export default function StudyScreen({
  phase,
  answerStyle,
  onAnswerStyleChange,
  studyMode,
  onStudyModeChange,
  miniLockedBy,
  miniStatus,
  status,
  sheet,
  isGrading,
  mine,
  result,
  onOpenSettings,
  economyEnabled,
  villageNews,
}: StudyScreenProps) {
  const drillsFull = usePassed(villageNews.drillsFullAt);
  const villageDot = villageNews.buildable || drillsFull;
  /**
   * 1問目を確定してから、回答欄に入力しているあいだは、押せるもの（モード切替・集落・進捗・設定）と
   * 出題に関係しない数字（段階・語数）を隠す。視界に押せるものがあると
   * 脱線のきっかけになる。回答欄からフォーカスが外れたら（キーボードを閉じた・
   * 4択で答えている）出す。出題は区切り無しで流れ続け結果発表も出ないので、
   * 「区切りで出す」だけだと1問答えたきり二度と戻らなくなる。
   *
   * 消さずに invisible で隠すのは、レイアウトを動かさないため。消すと
   * 1問目を送った瞬間に答案がせり上がり、打っている位置がずれる。
   *
   * ただしスマホ（幅が sm 未満、または横向きで背が 30rem 未満）では、モード切替の行だけは畳む（topRowClass）。
   * 記述式なので回答中は常にソフトウェアキーボードが出ていて、見える高さが
   * 半分ほどになる。そこで空いた1行（約44px）を残すと石板が窓に収まらない。
   * 畳むのは1問目を送ったときの1回だけで、窓送りの動きと同じ 0.3 秒で滑らせる。
   */
  const typing = useAnswerInputFocused();
  const focused = phase === "quiz" && status.answered > 0 && typing;
  const chromeClass = `transition-opacity duration-300 ${
    focused ? "pointer-events-none invisible opacity-0" : "opacity-100"
  }`;
  const topRowClass = `grid transition-[grid-template-rows,margin] duration-300 ${
    focused
      ? "grid-rows-[1fr] mb-1.5 max-sm:mb-0 max-sm:grid-rows-[0fr] [@media(height<30rem)]:mb-0 [@media(height<30rem)]:grid-rows-[0fr]"
      : "grid-rows-[1fr] mb-1.5"
  }`;

  return (
    /* 出題中は画面全体を坑道にする（MineWorld）。UI の枠の中に地層を置かず、
       ヘッダーも空・地層の上に札として浮かべる */
    <div
      className={`quiz-shell relative flex h-dvh flex-col overflow-hidden ${
        phase === "quiz" ? "text-ink-2" : "app-shell"
      }`}
      style={phase === "quiz" ? layerVars(mine.depth) : undefined}
    >
      {phase === "quiz" && <MineWorld />}
      <div
        className={`relative z-10 mx-auto flex h-full w-full max-w-3xl flex-col px-3 pt-3 ${
          phase === "quiz" ? "" : "pb-3"
        }`}
      >
        {/* 目標は1日の最初に一度だけ見せて消す。ヘッダーには常設しない（lib/dayStart.ts） */}
        {phase === "quiz" && (
          <DayStartBanner
            ready={status.ready}
            answered={status.answered}
            weekly={status.weeklyGoal}
            todaySets={status.todaySets}
            dailyGoal={status.dailyGoal}
          />
        )}
        <header className="shrink-0">
          {/* 操作ボタン（集落・進捗・設定）は同じ1行に置き、回答中はこの行ごと隠す。
              隠す行を1つにまとめ、残す数字の行との間に空いた行（穴）を作らないため */}
          <div className={topRowClass}>
            <div
              className={`flex min-h-0 items-center justify-between gap-2 ${focused ? "overflow-hidden" : ""}`}
            >
              {phase === "quiz" && (
                <div className={`min-w-0 ${chromeClass}`} aria-hidden={focused}>
                  <StudyModeToggle
                    value={studyMode}
                    onChange={onStudyModeChange}
                    lockedBy={miniLockedBy}
                  />
                </div>
              )}
              <nav
                className={`ml-auto flex shrink-0 items-center gap-1 rounded-md bg-surface-1 px-1 py-0.5 ${chromeClass}`}
                aria-hidden={focused}
              >
                {economyEnabled && (
                <Link
                  href="/village"
                  aria-label={villageDot ? "集落を開く（建てられる物・回収できる鉱石がある）" : "集落を開く"}
                  className="relative flex h-7 w-7 items-center justify-center rounded-md text-ink-3 transition hover:bg-surface-1 hover:text-ink-2"
                >
                  {/* 建てられる物・回収できる鉱石があるときの点（押すものは増やさない） */}
                  {villageDot && (
                    <span
                      aria-hidden
                      className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-accent ring-2 ring-surface-1"
                    />
                  )}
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
                    <path d="M3 11l9-7 9 7" />
                    <path d="M5 10v10h14V10" />
                    <path d="M10 20v-6h4v6" />
                  </svg>
                </Link>
                )}
                <Link
                  href="/progress"
                  aria-label="進捗を見る"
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
                    <path d="M4 19V10" />
                    <path d="M11 19V5" />
                    <path d="M18 19v-7" />
                  </svg>
                </Link>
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
              </nav>
            </div>
          </div>
          {/* 左右のまとまりは折り返さずに保ち、入りきらない幅ではまとまりごと
              2行目へ送る。操作ボタンを上の行へ移したので、スマホの幅でもふつうは1行に収まる。
              1行に収まっていれば、回答中に右のまとまりを隠しても空いた行が残らない */}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-ink-3">
            <div className="flex items-center gap-3 whitespace-nowrap rounded-md bg-surface-1 px-2 py-1">
              {/* 出題中に正解数を出すと、そこで正誤が漏れて小テストにならない。
                  集中中に残す数字はこれだけなので、一段大きく濃くする */}
              <span className="tabular-nums text-sm text-ink-2">
                {phase === "result" ? (
                  <>
                    <span className="text-ink-1">{status.score}</span>
                    {" / "}
                    {status.setSize} 正解
                  </>
                ) : (
                  /* 区切り無しで流れ続けるので、分母（10問）は出さない */
                  <>
                    <span className="text-ink-1">{status.answered}</span> 問
                  </>
                )}
              </span>
              {phase === "quiz" && (
                <AnswerStyleToggle value={answerStyle} onChange={onAnswerStyleChange} />
              )}
              {phase === "quiz" && miniStatus && (
                /* 小テストのいまのループと、まだ正解していない語の数（全部正解で次へ進む） */
                <span className="tabular-nums text-[11px] text-ink-3" aria-live="polite">
                  {miniStatus.label}
                  <span className="ml-1.5 text-ink-2">
                    残り {miniStatus.remaining}/{miniStatus.total}
                  </span>
                </span>
              )}
            </div>
          </div>

        </header>

        <main className="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden">
          {phase === "result" ? (
            <InlineResult
              evaluation={result.evaluation}
              score={status.score}
              playLimit={status.setSize}
              unlockedThisRun={result.unlockedThisRun}
              retention={result.retention}
              autoContinue={result.autoContinue}
              setDurationMs={result.setDurationMs}
              todayStudyMs={result.todayStudyMs}
              examDaysLeft={result.examDaysLeft}
              goalJustReached={result.goalJustReached}
              todaySets={status.todaySets}
              dailyGoal={status.dailyGoal}
              mine={<MinePanel mine={mine} />}
              answerSheet={
                <QuizSheet
                  {...sheet}
                  showConfusables
                  visibleSlots={sheet.visibleSlots.filter((slot) => {
                    const outcome = sheet.entries[slot]?.outcome;
                    return outcome != null && !outcome.correct;
                  })}
                />
              }
              onContinue={result.onContinue}
            />
          ) : (
            /* 上詰め固定・スクロールなし。出題中に見えているのは窓の3問だけで、
               下の答え合わせが済み次第、窓が1つずつ前へ進む。打っているあいだ
               答案が動かないので、次の設問を目で探し直す手間が要らない。
               出題中は答案を「縦穴に積まれた岩盤」として見せる（CLAUDE.md「採掘レイヤー」）。
               石板の列の右に縦長の坑道（空・草・炭鉱夫）を立て、設問1問が石板1枚。
               押せるものは置かない（掘るのは結果発表）。 */
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <MineAudio />
              {/* 縦が詰まった画面では、この枠ごと回答中の欄まで送る（TypingAnswerRow の keepInView） */}
              <div data-quiz-viewport className="min-h-0 flex-1 overflow-hidden">
                {/* 坑道は石板の列の右に縦に立てる（MineColumn）。石板と同じ枠に入れて、
                    keepInView で枠ごと送られても炭鉱夫が回答中の石板の横から離れないようにする */}
                <div
                  className="mine-shaft relative isolate min-h-full pt-12 pb-4 pl-3"
                  style={{ paddingRight: MINE_COLUMN_PX + 8 }}
                  data-fever={mine.fever ? "" : undefined}
                >
                  <QuizSheet {...sheet} />
                  <MineColumn
                    mine={mine}
                    hudEnd={
                      <LearningBadge
                        retained={result.retention.retained}
                        levelCounts={result.retention.levelCounts}
                        poolSize={result.retention.poolSize}
                        totalWords={result.retention.totalWords}
                        tier={status.tier}
                      />
                    }
                  />

                  {/* 全問打ち終えたのに採点が返っていないときだけ出る。
                      押すものが無いので割り込みにはならない（待ちの説明）。 */}
                  {isGrading && (
                    <div className="mx-auto mt-4 flex w-fit items-center justify-center gap-2 rounded-md bg-surface-1 px-3 py-1 text-xs text-ink-3">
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
                      採点中…
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

/**
 * 出題の流れの切り替え（流し続ける／小テスト）。セッションの始めに選ぶもので、
 * 1問ごとの操作ではない。回答中は操作ボタンと一緒に隠す。
 * 小テストは新語の発掘場を建てるまで鍵を付けて見せ、押すと集落へ案内する。
 */
function StudyModeToggle({
  value,
  onChange,
  lockedBy,
}: {
  value: StudyMode;
  onChange: (mode: StudyMode) => void;
  lockedBy: string | null;
}) {
  const options: { id: StudyMode; label: string }[] = [
    { id: "stream", label: "流す" },
    { id: "mini", label: "小テスト" },
  ];
  return (
    <div
      role="group"
      aria-label="出題の流れ"
      className="flex items-center rounded-md bg-surface-1 p-0.5 text-[11px]"
    >
      {options.map((option) => {
        const selected = value === option.id;
        const locked = option.id === "mini" && lockedBy !== null;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            title={locked ? `${lockedBy}を建てると使える` : undefined}
            onClick={() => {
              if (!selected) onChange(option.id);
            }}
            className={`flex items-center rounded px-2 py-1 transition-colors ${
              selected ? "bg-surface-2 text-ink-1" : "text-ink-3 hover:text-ink-2"
            } ${locked ? "opacity-60" : ""}`}
          >
            {locked && (
              <svg
                viewBox="0 0 24 24"
                className="mr-1 h-3 w-3"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>
            )}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 記述式と4択の切り替え。集中中も隠さない（電車に乗った瞬間に切り替えたい）。
 * 押しても出題は止まらず、まだ確定していない設問の答え方だけが変わる。
 */
function AnswerStyleToggle({
  value,
  onChange,
}: {
  value: AnswerStyle;
  onChange: (style: AnswerStyle) => void;
}) {
  const options: { id: AnswerStyle; label: string }[] = [
    { id: "typing", label: "記述" },
    { id: "choice", label: "4択" },
  ];
  return (
    <div
      role="group"
      aria-label="答え方"
      className="flex items-center rounded-md bg-surface-1 p-0.5 text-[11px]"
    >
      {options.map((option) => {
        const selected = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            onClick={() => {
              if (!selected) onChange(option.id);
            }}
            className={`rounded px-2 py-0.5 transition-colors ${
              selected ? "bg-surface-2 text-ink-1" : "text-ink-3 hover:text-ink-2"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 出題の枠（data-quiz-viewport）の中の回答欄にフォーカスがあるか。
 * 次の設問へ送るときは欄から欄へフォーカスが移り、一瞬どこにも無くなるので、
 * 移り終わった次のフレームで判定する（その瞬間にヘッダーがちらつかないように）。
 */
function useAnswerInputFocused(): boolean {
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = document.activeElement;
        setFocused(
          el instanceof HTMLElement &&
            (el.tagName === "INPUT" || el.tagName === "TEXTAREA") &&
            el.closest("[data-quiz-viewport]") !== null,
        );
      });
    };
    check();
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", check);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", check);
      document.removeEventListener("focusout", check);
    };
  }, []);
  return focused;
}
