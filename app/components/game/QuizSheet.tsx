"use client";

import type { CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import FirstFind from "./FirstFind";
import QuestionCard from "./QuestionCard";
import TypingAnswerRow from "./TypingAnswerRow";
import ChoiceAnswerRow from "./ChoiceAnswerRow";
import type { AnswerStyle } from "@/lib/answerStyle";
import { isQuestionEntry } from "@/lib/quizSet";
import { QuizEntry } from "@/lib/types";
import { discoveryOf, discoveryTiming } from "@/lib/discovery";
import { getPromptPhrase } from "@/lib/vocab/phrase";
import { getConfusable } from "@/lib/vocab";
import { RETENTION_LEVELS } from "@/lib/retention";
import {
  REVERSAL_REVEAL_MS,
  SlotDig,
  SlotFind,
  slotFlash,
  slotHit,
  slotRarity,
  slotReversal,
} from "./Mine";

export interface QuizSheetProps {
  entries: QuizEntry[];
  /**
   * いま画面に出す設問の添字。出題中は窓の3問ぶん（lib/quizSet.ts の
   * windowSlots）、結果発表では10問すべて。番号は添字から出すので、窓が
   * 進んでも「3」「4」と1セットの通し番号が続く。
   */
  visibleSlots: number[];
  isComposing: boolean;
  onInputChange: (slot: number, value: string) => void;
  onSubmitSlot: (slot: number) => void;
  /** 4択で選んだ訳語を確定する */
  onSubmitChoice?: (slot: number, chosen: string) => void;
  /**
   * いまの回答の形。まだ確定していない設問にだけ効く（確定済みは答えた形のまま描く）。
   * 既定は記述式
   */
  answerStyle?: AnswerStyle;
  onFocusSlot: (slot: number) => void;
  onCompositionStart: () => void;
  onCompositionEnd: () => void;
  registerInput: (slot: number, element: HTMLInputElement | null) => void;
  /** 誤答に紛らわしい語を添えるか。結果発表でだけ true */
  showConfusables?: boolean;
  /** 設問ごとの採掘の当たり（正解したその場で掘ったもの）。石板の中に出す */
  slotFinds?: Record<number, SlotDig>;
  /** 記述式の正解でその語が定着した設問。石板に「定着！」の札を出す */
  slotRetained?: Record<number, boolean>;
  /** 正解で大当たり以上・標本のとき石板を一瞬光らせる（告知）。予告を切っていれば出さない */
  flashOnHit?: boolean;
}

/** いま見えている設問のうち、まだ確定していない最初の1問（答えるべき欄） */
function firstOpenSlot(entries: QuizEntry[], visibleSlots: number[]): number | undefined {
  return visibleSlots.find((slot) => entries[slot] && !entries[slot].committed);
}

/**
 * 10問の小テストの答案用紙。出題中は窓の3問ずつ、結果発表では10問ぶんを描く。
 *
 * 画面遷移を挟まず、上から順に打って Enter で next へ送るだけにする。
 * 確定した回答は裏で採点に回り、正誤は設問ごとに採点が返り次第見せる
 * （随時採点＝`entry.outcome !== null` を revealed とする）。採点の待ち時間は
 * ユーザーのタイピングと重なって消える。
 *
 * 出題中に見せる数を3問に絞るのは、打っているあいだ紙を動かさないため。
 * 10問を縦に並べるとスマホではスクロールが要り、1問送るたびに画面が
 * ずれる。3問なら収まるので、答案は「入れ替わる」だけで動かない。
 *
 * 窓が進むとき（下が上へ繰り上がり、新しい設問が下に補充される）は
 * 瞬間的な差し替えにせず、コンベアのように動かす。上だった設問は
 * フェードしながら少し上へ抜け、下だった設問はそのまま上の位置へ
 * レイアウトアニメーションで滑らかに移動し、新しい設問は下からせり上がって
 * 入る。`layout` はキー（`${item.id}-${slot}` は窓が進んでも下→上では
 * 変わらない）が同じ要素だけに効くので、繰り上がる設問はその場「移動」に、
 * 抜ける設問と入る設問は enter/exit アニメーションになる。
 *
 * 読み上げは「回答欄にカーソルが入ったとき」に鳴らす。設問を目で追う動きと
 * 音が一致し、戻って解き直したときも自然にもう一度聞こえる。
 */
export default function QuizSheet({
  entries,
  visibleSlots,
  isComposing,
  onInputChange,
  onSubmitSlot,
  onSubmitChoice,
  answerStyle = "typing",
  onFocusSlot,
  onCompositionStart,
  onCompositionEnd,
  registerInput,
  showConfusables = false,
  slotFinds,
  slotRetained,
  flashOnHit = true,
}: QuizSheetProps) {
  const activeSlot = firstOpenSlot(entries, visibleSlots);
  return (
    // 送りは列ごと1枚ぶん、ひとかたまりで上へ動かす（目で追う動きを1つにする）。
    // 抜ける石板は popLayout で流れから外し、残りと同時に動かす（2段階に分けない）。
    // 石板の高さは採点の前後で変わらない（.mine-shaft の min-height）ので、
    // 回答中の欄はいつも同じ位置に止まる。
    <ol className="relative flex flex-col gap-4">
      <AnimatePresence initial={false} mode="popLayout">
        {visibleSlots.map((slot) => {
          const entry = entries[slot];
          if (!entry) return null;
          if (entry.flavor) {
            // 小テストの区切りの札。答えるものは無く、ほかの石板と同じ高さで流れていく
            return (
              <motion.li
                key={`${entry.item.id}-${slot}`}
                data-flavor=""
                layout="position"
                initial={{ y: "calc(100% + 1rem)" }}
                animate={{ y: 0 }}
                exit={{ opacity: 0, y: "calc(-100% - 1rem)" }}
                transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              >
                {entry.flavor.murmur ? (
                  <MurmurPlaque text={entry.flavor.title} />
                ) : (
                  <FlavorPlaque title={entry.flavor.title} note={entry.flavor.note} />
                )}
              </motion.li>
            );
          }
          const dig = slotFinds?.[slot];
          const hit = slotHit(dig);
          // 数が出る瞬間まで石板の光を遅らせる（逆転・初発見）
          const glowDelay =
            (slotReversal(dig) ? REVERSAL_REVEAL_MS : 0) +
            (dig && !dig.missed ? (discoveryTiming(dig.find)?.settle ?? 0) : 0);
          return (
            <motion.li
              key={`${entry.item.id}-${slot}`}
              data-hit={hit ?? undefined}
              // レア度（★4 SSR・★5 UR）の色で石板の縁を光らせる（大当たりの金色が優先。globals.css）
              data-rarity={slotRarity(slotFinds?.[slot]) ?? undefined}
              data-flash={flashOnHit && slotFlash(slotFinds?.[slot]) ? "" : undefined}
              // 逆転・初発見：石板の金色の光・告知を、数が出る瞬間まで遅らせる（globals.css）
              data-reversal={glowDelay > 0 ? "" : undefined}
              style={glowDelay > 0 ? ({ "--reveal-delay": `${glowDelay}ms` } as CSSProperties) : undefined}
              layout="position"
              initial={{ y: "calc(100% + 1rem)" }}
              animate={{ y: 0 }}
              exit={{ opacity: 0, y: "calc(-100% - 1rem)" }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            >
              <QuestionCard
                number={slot + 1 - plaquesBefore(entries, slot)}
                partOfSpeech={entry.item.partOfSpeech}
                word={entry.item.target}
                collocation={getPromptPhrase(entry.item)}
                answered={entry.committed}
                weak={entry.weak === true}
                revenge={entry.revenge === true}
                revengeLabel={entry.revengeLabel}
                level={entry.level}
                audioOnly={entry.audioOnly === true && entry.outcome === null}
              />
              <div className="mt-1.5">
                {(entry.committed ? entry.byChoice === true : answerStyle === "choice") &&
                entry.choices &&
                onSubmitChoice ? (
                  <ChoiceAnswerRow
                    choices={entry.choices}
                    chosen={entry.input}
                    active={slot === activeSlot}
                    committed={entry.committed}
                    outcome={entry.outcome}
                    onChoose={(choice) => onSubmitChoice(slot, choice)}
                    onActivate={() => onFocusSlot(slot)}
                  />
                ) : (
                  <TypingAnswerRow
                    inputRef={(element) => registerInput(slot, element)}
                    input={entry.input}
                    onInputChange={(value) => onInputChange(slot, value)}
                    onSubmit={() => onSubmitSlot(slot)}
                    onFocus={() => onFocusSlot(slot)}
                    onCompositionStart={onCompositionStart}
                    onCompositionEnd={onCompositionEnd}
                    isComposing={isComposing}
                    committed={entry.committed}
                    revealed={entry.outcome !== null}
                    outcome={entry.outcome}
                    autoFocus={slot === activeSlot}
                    confusable={showConfusables ? getConfusable(entry.item.id) : null}
                  />
                )}
              </div>
              {slotFinds?.[slot] &&
                (discoveryOf(slotFinds[slot].find) && !slotFinds[slot].missed ? (
                  <FirstFind dig={slotFinds[slot]} />
                ) : (
                  <SlotFind dig={slotFinds[slot]} />
                ))}
              {slotRetained?.[slot] && <RetainedStamp />}
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ol>
  );
}

/**
 * 小テストの区切りに挟むフレーバーテキストの札（セットの始まり・クリア・確認テスト）。
 * 石板に彫った銘板のように中央に置く。押すものも待ちも無く、答えていくうちに上へ流れていく
 */
function FlavorPlaque({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex h-full min-h-[9.5rem] flex-col items-center justify-center gap-2 px-3 text-center">
      <span aria-hidden className="text-[10px] tracking-[0.4em] text-ink-3">
        ◆ ◆ ◆
      </span>
      <p className="break-keep text-lg tracking-wider text-ink-1 sm:text-xl">{title}</p>
      {note && <p className="break-keep text-xs text-ink-2">{note}</p>}
    </div>
  );
}

/** 炭鉱夫の独り言（lib/minerMurmur.ts）。押すものも待ちも無く、石板の列と一緒に流れていく */
function MurmurPlaque({ text }: { text: string }) {
  return (
    <div className="flex h-full min-h-[9rem] flex-col items-center justify-center gap-2 px-3">
      <span className="text-[11px] tracking-widest text-ink-3">炭鉱夫</span>
      <p className="text-balance text-center text-base [word-break:auto-phrase] leading-relaxed text-ink-1 sm:text-lg">{text}</p>
    </div>
  );
}

/** それまでに挟んだ文字だけの石板の数（設問の番号に数えない） */
function plaquesBefore(entries: QuizEntry[], slot: number): number {
  return entries.slice(0, slot).filter((entry) => !isQuestionEntry(entry)).length;
}

/** 定着の色（定着ドーナツの Lv.5 と同じ緑）。「緑＝定着」をリングとそろえる */
const RETAINED_COLOR = RETENTION_LEVELS[5].color;

/**
 * 「定着！」の札。記述式の正解でその語が定着した（isRetained が偽→真）設問の石板に、
 * 判を押すように小さく載せる。結果発表を出さなくなっても、学習が進んだ瞬間を見せるため。
 *
 * 石板の上の縁に絶対配置で重ね（読み上げボタンの左）、石板の高さは変えない。
 * 押すものではない（pointer-events-none）。transform と不透明度だけで動かし、
 * 入力を止めない（CLAUDE.md「採掘レイヤー」の演出と同じ扱い）。
 */
function RetainedStamp() {
  return (
    <motion.span
      initial={{ opacity: 0, scale: 1.9, rotate: -16 }}
      animate={{ opacity: 1, scale: 1, rotate: -6 }}
      transition={{ duration: 0.28, ease: "easeOut", delay: 0.15 }}
      className="pointer-events-none absolute -top-3 right-11 rounded px-1.5 py-px text-[11px] tracking-wider shadow-[0_1px_0_rgba(0,0,0,0.35)]"
      style={{ backgroundColor: RETAINED_COLOR, color: "#12141A" }}
      aria-live="polite"
    >
      定着！
    </motion.span>
  );
}
