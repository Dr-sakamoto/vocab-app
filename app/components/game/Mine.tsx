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
 * 炭鉱夫のおっさん。digging のあいだだけツルハシを振る。
 * 色はトークン経由（currentColor と CSS 変数）で決める。
 */
function Miner({ swinging, swingKey }: { swinging: boolean; swingKey: number }) {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0 text-ink-2" aria-hidden>
      {/* ヘルメットとライト */}
      <path d="M9 11a6 6 0 0 1 12 0z" fill="var(--accent)" />
      <circle cx="15" cy="8.2" r="1.2" fill="var(--surface-1)" />
      {/* 顔とひげ */}
      <circle cx="15" cy="14" r="3.6" fill="currentColor" opacity="0.85" />
      <path d="M12 15.5q3 2.6 6 0" stroke="var(--surface-0)" strokeWidth="1.2" fill="none" />
      {/* 胴体 */}
      <rect x="11" y="18" width="8" height="8" rx="2" fill="currentColor" opacity="0.6" />
      <rect x="11.5" y="26" width="2.6" height="4" fill="currentColor" opacity="0.6" />
      <rect x="15.9" y="26" width="2.6" height="4" fill="currentColor" opacity="0.6" />
      {/* ツルハシ（肩を支点に振る） */}
      <motion.g
        key={swingKey}
        style={{ originX: "19px", originY: "20px" }}
        initial={{ rotate: swinging ? -50 : 0 }}
        animate={{ rotate: 0 }}
        transition={{ duration: 0.18, ease: "easeIn" }}
      >
        <path d="M19 20l8-6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M24 10.5q4.5 1 4.8 6" stroke="var(--ink-3)" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      </motion.g>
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
 * 出題中に出す1行。押せるものは無く、何も止めない。
 * 正解が返るたびに保留ランプが1つ点くだけで、掘るのは結果発表に回す。
 */
export function MineStrip({ mine }: { mine: MineView }) {
  return (
    <div
      className="flex items-center gap-2 text-xs text-ink-3"
      aria-label="採掘"
    >
      <Miner swinging={false} swingKey={0} />
      <span className="tabular-nums">地下 {mine.depth}m</span>
      <SwingLamps count={mine.pendingSwings} />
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
        <Miner swinging={mine.digging} swingKey={finds.length} />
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
