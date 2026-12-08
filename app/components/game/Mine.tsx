"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Find } from "@/lib/mining";

/** 画面に出す採掘の状態（QuizGameContext が組み立てる） */
export interface MineView {
  /** 掘り進めた深さ（ブロック数） */
  depth: number;
  /** 保留中の振り。出題中はこのセットの正解ぶんも足して見せる */
  pendingSwings: number;
  /** 結果発表でいま消化中か */
  digging: boolean;
  /** この結果発表で掘り出したもの（古い順） */
  finds: Find[];
  /** 図鑑の完成度 */
  collected: number;
  totalSpecimens: number;
  /** 岩盤が割れている一番深い地層 */
  stratumName: string;
  /** 次の岩盤まで。全部割れていれば null */
  nextStratum: { name: string; retainedRequired: number; retained: number } | null;
}

/** 保留ランプとして並べる最大数。これを超えたら数で添える */
const MAX_LAMPS = 10;

/**
 * 炭鉱夫のおっさん（ユーザーのラフ画を元にした絵）。
 * 白いヘルメットに黄色いライト、黒いひげ、黄色いシャツに青いつなぎ、赤い長靴。
 * ツルハシは肩に担いでいて、swinging のときだけ振り下ろす。
 * キャラクターの服の色は絵の一部なのでテーマに依らず固定する。
 */
function Miner({
  swinging,
  swingKey,
  className = "h-8 w-8",
}: {
  swinging: boolean;
  swingKey: number;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 40 60" className={`shrink-0 ${className}`} aria-hidden>
      {/* ツルハシ（体の後ろ）。肩（右上）を支点に、振るときは前へ倒す */}
      <motion.g
        key={swingKey}
        style={{ originX: "29px", originY: "31px" }}
        initial={{ rotate: swinging ? 70 : 0 }}
        animate={{ rotate: 0 }}
        transition={{ duration: 0.2, ease: "easeIn" }}
      >
        <path d="M8 39L34 8" stroke="#a3192c" strokeWidth="2.2" strokeLinecap="round" />
        <path
          d="M28 4q8 1 9 14"
          stroke="#7a7a7a"
          strokeWidth="2.6"
          fill="none"
          strokeLinecap="round"
        />
      </motion.g>
      <g stroke="#111" strokeWidth="1.2" strokeLinejoin="round">
        {/* 長靴と脚 */}
        <rect x="13" y="47" width="5" height="8" fill="#3b6ea5" />
        <rect x="21" y="47" width="5" height="8" fill="#3b6ea5" />
        <path d="M11.5 55h7v3h-7z" fill="#a3192c" />
        <path d="M20.5 55h7v3h-7z" fill="#a3192c" />
        {/* シャツとつなぎ */}
        <path d="M10 30q9.5-4 19 0v6H10z" fill="#f5e03b" />
        <path d="M11 34h17v14H11z" fill="#3b6ea5" />
        <path d="M13 30v5M26 30v5" stroke="#3b6ea5" strokeWidth="2.4" />
        <circle cx="13.5" cy="34.5" r="0.9" fill="#e8b93a" strokeWidth="0.6" />
        <circle cx="25.5" cy="34.5" r="0.9" fill="#e8b93a" strokeWidth="0.6" />
        {/* 腕と手袋 */}
        <path d="M10 31l-3 8" stroke="#f5e03b" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M29 31l2 9" stroke="#f5e03b" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="7" cy="39.5" r="1.9" fill="#fff" />
        <circle cx="31.3" cy="41" r="1.9" fill="#fff" />
        {/* 顔 */}
        <rect x="12" y="17" width="15" height="13" rx="3" fill="#f6c9a8" />
        <circle cx="16" cy="21.5" r="0.9" fill="#111" stroke="none" />
        <circle cx="23" cy="21.5" r="0.9" fill="#111" stroke="none" />
        <path d="M18.6 21.5q1.8 0 1.8 3.2h-2.6z" fill="#ef9a72" strokeWidth="0.8" />
        {/* ひげ */}
        <path d="M14 26.5q5.5-3 11 0q-2.5 2-5.5 0.6q-3 1.4-5.5-0.6z" fill="#111" />
        {/* ヘルメット */}
        <path d="M11.5 16a8 8 0 0 1 16 0z" fill="#fff" />
        <rect x="9.5" y="15.5" width="20" height="2.6" rx="1.3" fill="#fff" />
        <rect x="11.5" y="13.6" width="16" height="2" fill="#8b8b8b" strokeWidth="0.8" />
        <circle cx="19.5" cy="12" r="2" fill="#f5e03b" />
      </g>
    </svg>
  );
}

/**
 * ツルハシの保留ランプ。点いている数がそのまま、まだ振っていない振りの数。
 * パチンコの保留玉と同じで、溜まるのは「掘る権利」であって鉱石ではない。
 */
function SwingLamps({ count }: { count: number }) {
  const shown = Math.min(count, MAX_LAMPS);
  return (
    <span
      className="flex items-center gap-1"
      role="img"
      aria-label={`保留 ${count} 振り`}
      title={`保留 ${count} 振り`}
    >
      {Array.from({ length: MAX_LAMPS }).map((_, i) => (
        <span
          key={i}
          className={`h-1.5 w-1.5 rounded-full transition-colors duration-200 ${
            i < shown ? "bg-accent" : "bg-line"
          }`}
        />
      ))}
      {count > MAX_LAMPS && (
        <span className="tabular-nums text-accent">+{count - MAX_LAMPS}</span>
      )}
    </span>
  );
}

/**
 * 出題中の地上。空・草・土の断面に縦穴の口が開いていて、炭鉱夫がその縁に立つ。
 * 下には答案（縦穴に積まれた岩盤）が続く（StudyScreen の .mine-shaft）。
 * 押せるものは無く、何も止めない。正解が返るたびに保留ランプが1つ点くだけで、
 * 掘るのは結果発表に回す。
 */
export function MineSurface({ mine }: { mine: MineView }) {
  return (
    <div className="mine-surface relative h-24 overflow-hidden" aria-label="採掘">
      {/* 雲 */}
      <span
        className="absolute left-[30%] top-9 h-4 w-14 rounded-full"
        style={{ backgroundColor: "var(--mine-cloud)" }}
      />
      <span
        className="absolute left-[58%] top-2 h-3 w-10 rounded-full"
        style={{ backgroundColor: "var(--mine-cloud)" }}
      />
      {/* 深さと保留ランプ。空の上なので地の色の札に載せて読ませる */}
      <div className="absolute left-2 top-1.5 flex items-center gap-2 rounded-md bg-surface-1 px-2 py-1 text-[11px] text-ink-3">
        <span className="tabular-nums text-ink-2">地下 {mine.depth}m</span>
        <SwingLamps count={mine.pendingSwings} />
      </div>
      {/* 炭鉱夫は縦穴の縁（草の上）に立つ */}
      <div className="absolute bottom-[20%] right-[10%]">
        <Miner swinging={false} swingKey={0} className="h-[70px] w-[47px]" />
      </div>
    </div>
  );
}

/**
 * 結果発表の採掘パネル。保留した振りをおっさんが1振りずつ消化して掘り進み、
 * そのたびに出てきたものが右から並ぶ。中身は坑道に先に埋まっていて、
 * 振りはそれを開けていくだけ（lib/mining.ts）。
 */
export function MinePanel({ mine }: { mine: MineView }) {
  const { finds } = mine;
  const newSpecimens = finds.filter((f) => f.kind === "specimen" && f.isNew);
  const totals = new Map<string, { name: string; color: string; count: number }>();
  for (const f of finds) {
    if (f.kind !== "resource") continue;
    const cur = totals.get(f.ore.id) ?? { name: f.ore.name, color: f.ore.color, count: 0 };
    cur.count += 1;
    totals.set(f.ore.id, cur);
  }

  return (
    <div className="prompt-card mb-3 p-3">
      <div className="flex items-center gap-3">
        <Miner swinging={mine.digging} swingKey={finds.length} className="h-12 w-9" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-ink-3">
            <span>
              <span className="tabular-nums text-sm text-ink-1">地下 {mine.depth}m</span>
              <span className="ml-2">{mine.stratumName}</span>
            </span>
            <SwingLamps count={mine.pendingSwings} />
          </div>
          {/* 掘ったものを1つずつ並べる。直近のものだけ */}
          <div className="mt-1.5 flex h-4 items-center gap-1 overflow-hidden">
            <AnimatePresence initial={false}>
              {finds.slice(-24).map((f, i) => (
                <motion.span
                  key={finds.length - Math.min(finds.length, 24) + i}
                  initial={{ opacity: 0, y: -6, scale: 0.6 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.18 }}
                  className={`h-3 w-3 shrink-0 rounded-sm ${
                    f.kind === "specimen" ? "ring-2 ring-accent" : ""
                  }`}
                  style={{
                    backgroundColor: f.kind === "resource" ? f.ore.color : f.specimen.color,
                  }}
                  title={f.kind === "resource" ? f.ore.name : f.specimen.name}
                />
              ))}
            </AnimatePresence>
            {finds.length === 0 && !mine.digging && (
              <span className="text-[11px] text-ink-3">
                {mine.pendingSwings > 0 ? "掘り始める…" : "正解するとツルハシの振りが溜まる"}
              </span>
            )}
          </div>
        </div>
      </div>

      {totals.size > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-3">
          {[...totals.values()].map((t) => (
            <span key={t.name} className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: t.color }} />
              {t.name}
              <span className="tabular-nums text-ink-2">×{t.count}</span>
            </span>
          ))}
        </div>
      )}

      <AnimatePresence>
        {newSpecimens.map((f) =>
          f.kind === "specimen" ? (
            <motion.div
              key={f.specimen.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="mt-2 flex items-center gap-2 rounded-md bg-surface-2 px-2.5 py-2"
            >
              <span
                className="h-5 w-5 shrink-0 rotate-45 rounded-sm"
                style={{ backgroundColor: f.specimen.color }}
              />
              <div className="min-w-0">
                <div className="text-sm text-positive">新しい標本：{f.specimen.name}</div>
                <div className="text-[11px] text-ink-3">
                  {f.specimen.formula}・硬度 {f.specimen.hardness}
                </div>
              </div>
            </motion.div>
          ) : null,
        )}
      </AnimatePresence>

      <div className="mt-2 flex flex-wrap justify-between gap-x-3 text-[11px] tabular-nums text-ink-3">
        <span>
          図鑑 {mine.collected} / {mine.totalSpecimens}
        </span>
        {mine.nextStratum && (
          <span>
            次の岩盤「{mine.nextStratum.name}」まで 定着 {mine.nextStratum.retained} /{" "}
            {mine.nextStratum.retainedRequired} 語
          </span>
        )}
      </div>
    </div>
  );
}
