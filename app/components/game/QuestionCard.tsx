"use client";

import { RETENTION_LEVELS } from "@/lib/retention";
import { speakEnglishWord } from "@/lib/speech";

export interface QuestionCardProps {
  /** 小テストの設問番号（1始まり） */
  number: number;
  partOfSpeech: string;
  word: string;
  /**
   * 句動詞の意味を固定する、頻出の目的語。`take in` に対する `nutrients` など。
   * 単語の後ろに `[ ]` で添える。訳す対象ではないことを括弧で示す。
   */
  collocation?: string;
  /**
   * 回答を確定済みか。番号の濃さだけで示し、正誤は一切出さない。
   * 1問ごとに正誤が出ると、そこで手が止まって小テストにならない。
   */
  answered?: boolean;
  /**
   * 単語と目的語を伏せ、読み上げだけで出す（lib/audioQuestion.ts）。
   * 呼び出し側は採点が返るまでだけ true にする。
   */
  audioOnly?: boolean;
  /**
   * 苦手な語（採掘の配当が上がる）。「苦手」のバッジを添えて、
   * いま正解すると報酬が上がることを見せる。
   */
  weak?: boolean;
  /** 前に間違えた語（「取り返せ」）。苦手より優先して出す */
  revenge?: boolean;
  /** 札に添える、前に逃したもの（「金鉱石 7,200」など） */
  revengeLabel?: string;
  /**
   * 出した瞬間の定着レベル（0＝まだ答えていない新しい語〜5）。0 は「NEW」の札、
   * 1〜5 は言葉を使わない5段のゲージで見せる。渡さなければどちらも出さない。
   */
  level?: 0 | 1 | 2 | 3 | 4 | 5;
}

/**
 * 定着度の5段ゲージ。右上がりの5本の棒を、定着レベルの数だけ段の色で点す。
 * 文字を使わず、色と本数だけで「どれくらい覚えているか」を読ませる。
 * 絶対寸法で固定し、石板の高さも入力も動かさない。
 */
function RetentionGauge({ level }: { level: 1 | 2 | 3 | 4 | 5 }) {
  const color = RETENTION_LEVELS[level].color;
  return (
    <span
      role="img"
      aria-label={`定着度 ${level}/5`}
      className="ml-2 inline-flex h-3 items-end gap-[2px] align-middle"
    >
      {[1, 2, 3, 4, 5].map((step) => (
        <span
          key={step}
          className={`w-[3px] rounded-[1px] ${step <= level ? "" : "bg-ink-3 opacity-30"}`}
          style={{
            height: `${4 + step * 1.6}px`,
            ...(step <= level ? { backgroundColor: color } : {}),
          }}
        />
      ))}
    </span>
  );
}

/**
 * 小テスト1問ぶんの設問行。英単語・品詞・（あれば）目的語だけを見せる。
 *
 * 配色・組みの方針:
 * - 単語に発光（drop-shadow）を掛けない。グローは字形のエッジを鈍らせ、
 *   未知語の綴りを読み取る妨げになる。
 * - 字間を詰めない。未知の綴りは「読む」より「解読する」作業に近く、
 *   詰まった字間は文字同士の混雑（crowding）で不利になる。
 * - 補助要素（番号・品詞・読み上げ）はすべて無彩色。彩度を持つのは
 *   ユーザーが次に取るべき行動だけにする。
 * - 目的語は単語より小さく淡くする。答えるべきなのは句動詞のほうで、
 *   目的語は意味を絞り込むためのアンカーでしかない。
 */
export default function QuestionCard({
  number,
  partOfSpeech,
  word,
  collocation,
  answered = false,
  audioOnly = false,
  weak = false,
  revenge = false,
  revengeLabel,
  level,
}: QuestionCardProps) {
  // 目的語まで含めて読み上げる。チャンクごと音で覚えるほうが、
  // 句動詞単体で覚えるより意味の想起が速い。
  const spokenText = collocation ? `${word} ${collocation}` : word;

  return (
    <div className="flex items-baseline gap-2.5">
      <span
        className={`w-5 shrink-0 text-right text-xs tabular-nums ${
          answered ? "text-ink-2" : "text-ink-3"
        }`}
      >
        {number}
      </span>
      <div className="min-w-0 flex-1">
        {audioOnly ? (
          /* 単語の代わりに置く。押すものではなく「聞いて答える」の説明。
             もう一度聞くのは右端の再生ボタン（ふだんと同じ位置） */
          <span className="text-base text-ink-2">音を聞いて答える</span>
        ) : (
          <>
            <span className="break-words font-word text-2xl leading-tight tracking-[0.01em] text-ink-1 sm:text-3xl">
              {word}
            </span>
            {collocation && (
              <span className="ml-1.5 text-base text-ink-3">[{collocation}]</span>
            )}
          </>
        )}
        <span className="ml-2 whitespace-nowrap text-[11px] tracking-[0.16em] text-ink-3">
          {partOfSpeech}
        </span>
        {level === 0 && (
          <span className="ml-2 inline-block whitespace-nowrap rounded-sm bg-surface-2 px-1.5 align-middle text-[10px] tracking-[0.12em] text-ink-2">
            NEW
          </span>
        )}
        {level !== undefined && level !== 0 && <RetentionGauge level={level} />}
        {revenge ? (
          /* 逃したものの名前まで入れると長く、行に並べると折り返して石板が伸びる。
             石板の上の縁に載せる（絶対配置。右寄りの「定着！」の札とは重ならない） */
          <span className="pointer-events-none absolute -top-2.5 left-7 whitespace-nowrap rounded bg-accent px-1.5 text-[11px] text-accent-ink">
            取り返せ
            {revengeLabel && <span className="ml-1 tabular-nums">{revengeLabel}</span>}
          </span>
        ) : (
          weak && (
            <span className="ml-2 inline-block whitespace-nowrap rounded border border-accent px-1.5 align-middle text-[11px] text-accent">
              苦手
            </span>
          )
        )}
      </div>
      <button
        type="button"
        onClick={() => speakEnglishWord(spokenText)}
        aria-label={audioOnly ? "もう一度聞く" : `${word} を読み上げる`}
        className="flex h-7 w-7 shrink-0 items-center justify-center self-center rounded-md text-ink-3 transition hover:bg-surface-2 hover:text-ink-2"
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
          <path d="M4 9v6h4l5 4V5L8 9H4Z" />
          <path d="M16.5 8.5a5 5 0 0 1 0 7" />
          <path d="M19 6a8.5 8.5 0 0 1 0 12" />
        </svg>
      </button>
    </div>
  );
}
