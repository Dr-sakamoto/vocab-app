"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { startBgm, stopBgm, unlockMineAudio } from "@/lib/mineSound";
import { PICKAXES } from "@/lib/mineEconomy";

function pickaxeName(level: number): string {
  return PICKAXES[level]?.name ?? "ツルハシ";
}
import {
  FeverEvent,
  Find,
  PAYOUT_TIERS,
  PayoutTierId,
  RESOURCE_ORES,
  specimenRarity,
} from "@/lib/mining";

/** 画面に出す採掘の状態（QuizGameContext が組み立てる） */
/** 設問1問ぶんの採掘結果。missed は不正解・無回答で逃したもの */
export interface SlotDig {
  find: Find;
  missed: boolean;
}

export interface MineView {
  /** 掘り進めた深さ（ブロック数） */
  depth: number;
  /** 保留中の振り。出題中はこのセットの正解ぶんも足して見せる */
  pendingSwings: number;
  /** 炭鉱夫がツルハシを振った回数（外れも振る）。変わるたびに1振りする */
  swingCount: number;
  /** この結果発表で掘り出したもの（古い順） */
  finds: Find[];
  /** 図鑑の完成度 */
  collected: number;
  totalSpecimens: number;
  /** 天井（標本確定）まであと何振りか。0 なら次の問題で確定 */
  ceilingLeft: number;
  /** 熱ゲージ（正解で増え、減らない）。満タンで確変の突入抽選 */
  heat: number;
  heatMax: number;
  /** 確変中か（継続抽選待ちを含む） */
  fever: boolean;
  /** 確変の残り問題数 */
  feverLeft: number;
  /** 確変の連チャン数 */
  feverChain: number;
  /** 確変の出来事（突入・継続・終了）。key が変わるたびに一言出す */
  feverNotice: { event: FeverEvent; key: number } | null;
  /** 次のツルハシと、その費用の貯まり具合（0〜1）。最上段なら null */
  nextPickaxe: { name: string; progress: number } | null;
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
 * ツルハシは肩に担いでいて、swinging のとき（swingKey が変わるたび）に一度振りかぶって振り下ろす。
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
        initial={{ rotate: 0 }}
        animate={swinging ? { rotate: [0, -35, 80, 0] } : { rotate: 0 }}
        transition={{ duration: 0.38, times: [0, 0.35, 0.65, 1], ease: "easeInOut" }}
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
 * 天井（標本確定）までの残り振り数。近いほど目立たせる（目標勾配）。
 * 届いたら「標本確定」を出す。
 */
function CeilingCounter({ left }: { left: number }) {
  if (left <= 0) {
    return <span className="mine-rainbow tabular-nums">天井！標本確定</span>;
  }
  return (
    <span className={`tabular-nums ${left <= 10 ? "text-accent" : ""}`}>
      天井まで あと {left} 振り
    </span>
  );
}

/** 熱ゲージ。正解で1目盛り進み、減らない。「あと N 問で満タン」を添える */
function HeatGauge({ heat, max }: { heat: number; max: number }) {
  const left = max - heat;
  return (
    <span className="flex items-center gap-1.5" role="img" aria-label={`熱 ${heat} / ${max}`}>
      <span>熱</span>
      <span className="relative h-1.5 w-16 overflow-hidden rounded-full bg-line">
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-accent transition-[width] duration-300"
          style={{ width: `${(heat / max) * 100}%` }}
        />
      </span>
      <span className={`tabular-nums ${left <= 3 ? "text-accent" : ""}`}>
        あと {left} 問で満タン
      </span>
    </span>
  );
}

const FEVER_TEXT: Record<FeverEvent, string> = {
  enter: "確変突入！",
  continue: "確変継続！",
  miss: "突入ならず…",
  end: "確変終了",
};

/**
 * 確変の出来事を坑道の断面に一言出して、しばらくで消す。押すものも待ちも無い
 * （出ているあいだも入力はそのまま続く）。
 */
function FeverBanner({ notice }: { notice: MineView["feverNotice"] }) {
  const [shownKey, setShownKey] = useState<number | null>(null);
  useEffect(() => {
    if (!notice) return;
    const show = window.setTimeout(() => setShownKey(notice.key), 0);
    const hide = window.setTimeout(() => setShownKey(null), 1800);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [notice]);
  const visible = notice !== null && shownKey === notice.key;
  const big = notice?.event === "enter" || notice?.event === "continue";
  return (
    <AnimatePresence>
      {visible && notice && (
        <motion.div
          key={notice.key}
          initial={{ opacity: 0, scale: big ? 2.2 : 1.2 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="pointer-events-none absolute inset-x-0 top-9 flex justify-center"
          aria-live="polite"
        >
          <span
            className={`rounded-md px-3 py-1 text-base tracking-wider ${
              big ? "mine-rainbow-bg text-accent-ink" : "bg-surface-1 text-ink-3"
            }`}
          >
            {FEVER_TEXT[notice.event]}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** 1ブロック掘るごとに地面が上へずれる量（px） */
const BLOCK_PX = 12;
/** 地表（草の上端）の位置。地上が見えているあいだの、炭鉱夫の足元 */
const GROUND_TOP_PX = 76;
/** 地下に入ったあと炭鉱夫の足元を置く位置。ここから先は地面のほうが上へ流れる */
const MINER_FLOOR_PX = 90;

/** 深さごとの地層の見た目（色だけの飾り。図鑑の地層＝岩盤の解放とは別） */
const LAYER_BANDS = [
  { from: 0, name: "表土", tone: "var(--mine-dirt)" },
  { from: 60, name: "粘土層", tone: "#8a5b4f" },
  { from: 160, name: "砂岩層", tone: "#a07f5a" },
  { from: 320, name: "石灰岩層", tone: "#8f8b80" },
  { from: 560, name: "花崗岩層", tone: "#6f6a72" },
  { from: 900, name: "玄武岩層", tone: "#4a4650" },
];

function layerAt(depth: number) {
  let band = LAYER_BANDS[0];
  for (const b of LAYER_BANDS) if (depth >= b.from) band = b;
  return band;
}

/**
 * 地上から坑道の断面。炭鉱夫は掘った縦穴の底に立ち、1振りごとに1ブロックずつ潜る。
 * 最初は炭鉱夫が穴の中へ下りていき、足元が枠の下に着いたあとは、地面のほうが
 * 上へ流れて（カメラが追って）潜り続けているように見せる。深くなるほど暗くなり、
 * 地層の色も変わる。入力は止めない（見せるだけ）。
 */
export function MineSurface({ mine }: { mine: MineView }) {
  const dug = mine.depth * BLOCK_PX;
  // カメラ：炭鉱夫が床の位置に着くまでは動かさず、そのあとは掘ったぶんだけ下へ追う
  const camera = Math.max(0, dug - (MINER_FLOOR_PX - GROUND_TOP_PX));
  const groundTop = GROUND_TOP_PX - camera;
  const minerFeet = GROUND_TOP_PX + dug - camera;
  const layer = layerAt(mine.depth);
  const darkness = Math.min(0.45, mine.depth / 1500);
  const move = "transform 0.45s cubic-bezier(0.22,1,0.36,1), top 0.45s cubic-bezier(0.22,1,0.36,1), background-position 0.45s cubic-bezier(0.22,1,0.36,1)";

  return (
    <div
      className="mine-surface relative h-24 overflow-hidden"
      aria-label="採掘"
      data-fever={mine.fever ? "" : undefined}
    >
      {/* 雲（地上が見えているあいだだけ） */}
      <div className="absolute inset-0" style={{ transform: `translateY(${-camera}px)`, transition: move }}>
        <span
          className="absolute left-[30%] top-9 h-4 w-14 rounded-full"
          style={{ backgroundColor: "var(--mine-cloud)" }}
        />
        <span
          className="absolute left-[58%] top-2 h-3 w-10 rounded-full"
          style={{ backgroundColor: "var(--mine-cloud)" }}
        />
      </div>
      {/* 地面。上端が地表で、下へは模様を流して無限に続ける */}
      <div
        className="mine-ground absolute inset-x-0 bottom-0"
        style={{
          top: Math.max(-8, groundTop),
          backgroundColor: layer.tone,
          backgroundPosition: `0 ${-camera}px`,
          transition: `${move}, background-color 1.2s`,
        }}
      >
        {groundTop > -8 && <div className="mine-grass-strip absolute inset-x-0 top-0 h-2" />}
      </div>
      {/* 掘った縦穴（炭鉱夫の背後の暗い筒） */}
      <div
        className="mine-hole absolute right-[10%] w-[47px]"
        style={{
          top: Math.max(0, groundTop + 8),
          height: Math.max(0, minerFeet - Math.max(0, groundTop + 8)),
          transition: move,
        }}
      />
      {/* 深くなるほど暗く。炭鉱夫のヘルメットの灯りだけが残る */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at calc(90% - 23px) ${minerFeet - 58}px, transparent 0 48px, rgba(0,0,0,${darkness}) 110px)`,
          transition: "background 0.45s",
        }}
      />
      {/* 深さと保留ランプ。地の色の札に載せて読ませる */}
      <div className="absolute left-2 top-1.5 flex items-center gap-2 rounded-md bg-surface-1 px-2 py-1 text-[11px] text-ink-3">
        <span className="tabular-nums text-ink-2">地下 {mine.depth}m</span>
        {mine.depth > 0 && <span>{layer.name}</span>}
        <CeilingCounter left={mine.ceilingLeft} />
      </div>
      {/* 熱ゲージ（確変中は残り問題数）。減らないので、満タンまでの近さだけを見せる */}
      <div className="absolute left-2 top-8 flex items-center gap-2 rounded-md bg-surface-1 px-2 py-1 text-[11px] text-ink-3">
        {mine.fever ? (
          <span className="mine-rainbow tabular-nums">
            確変 残り {mine.feverLeft} 問{mine.feverChain > 1 ? `（${mine.feverChain}連）` : ""}
          </span>
        ) : (
          <HeatGauge heat={mine.heat} max={mine.heatMax} />
        )}
      </div>
      {/* 次のツルハシまでの貯まり具合。いつも少し足りない状態を見せる */}
      {mine.nextPickaxe && (
        <div className="absolute left-2 top-[3.6rem] flex items-center gap-1.5 rounded-md bg-surface-1 px-2 py-1 text-[11px] text-ink-3">
          <span>{mine.nextPickaxe.name}まで</span>
          <span className="tabular-nums text-ink-2">
            {Math.floor(mine.nextPickaxe.progress * 100)}%
          </span>
        </div>
      )}
      <FeverBanner notice={mine.feverNotice} />
      {/* 炭鉱夫は縦穴の底に立ち、正解が返るたびにその場で1振りして1ブロック潜る */}
      <div
        className="absolute right-[10%]"
        style={{ top: minerFeet - 70, transition: move }}
      >
        <Miner
          swinging={mine.swingCount > 0}
          swingKey={mine.swingCount}
          className="h-[70px] w-[47px]"
        />
      </div>
    </div>
  );
}

/** 鉱石のアイコン。資源は角ばった原石、標本は結晶（ひし形）で描き分ける */
export function OreIcon({
  color,
  specimen = false,
  className = "h-4 w-4",
}: {
  color: string;
  specimen?: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 20 20" className={`shrink-0 ${className}`} aria-hidden>
      {specimen ? (
        <path d="M10 1l7 9-7 9-7-9z" fill={color} stroke="var(--mine-outline)" strokeWidth="1.4" />
      ) : (
        <path
          d="M4 7l5-4 6 2 3 6-3 6H7l-4-5z"
          fill={color}
          stroke="var(--mine-outline)"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}
      <path d="M8 6l3 1" stroke="var(--mine-cloud)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** レア度の星。数がそのままレア度 */
function Stars({ count }: { count: number }) {
  return (
    <span className="tracking-[0.1em] text-accent" aria-label={`レア度 ${count}`}>
      {"★".repeat(count)}
    </span>
  );
}

function findName(f: Find): string {
  return f.kind === "resource" ? f.ore.name : f.specimen.name;
}

function findColor(f: Find): string {
  return f.kind === "resource" ? f.ore.color : f.specimen.color;
}

function findRarity(f: Find): number {
  return f.kind === "resource" ? f.ore.rarity : specimenRarity(f.specimen);
}

/**
 * 1振りぶんの当たり表示。
 * - 初めての鉱石：「〇〇を手に入れた！ ★★」（星はレア度）を大きく出す
 * - 2個目以降：アイコンと星（レア度）と「+15」を短く出す
 */
function LatestFind({ find }: { find: Find }) {
  if (find.isNew) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: [0.6, 1.12, 1] }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="flex items-center gap-2.5 rounded-md bg-surface-2 px-3 py-2"
      >
        <OreIcon color={findColor(find)} specimen={find.kind === "specimen"} className="h-8 w-8" />
        <div className="min-w-0">
          <div className="text-base text-ink-1">{findName(find)}を手に入れた！</div>
          <div className="flex items-center gap-2 text-xs text-ink-3">
            <Stars count={findRarity(find)} />
            {find.kind === "resource" && <span className="tabular-nums">+{find.amount}</span>}
          </div>
        </div>
      </motion.div>
    );
  }
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="flex items-center justify-center gap-2 py-2"
    >
      <OreIcon color={findColor(find)} specimen={find.kind === "specimen"} className="h-6 w-6" />
      <Stars count={findRarity(find)} />
      <span className="tabular-nums text-xl text-ink-1">
        +{find.kind === "resource" ? find.amount : 1}
      </span>
    </motion.div>
  );
}

/** 0 から目標の数まで、短く数え上げる（数の大きさを目で追わせる） */
function CountUp({
  value,
  durationMs = 450,
  power = 3,
}: {
  value: number;
  durationMs?: number;
  /** 減速の強さ。大きいほど終わり際でゆっくり止まる */
  power?: number;
}) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      // 終わりに向けて減速する（最後の桁がゆっくり決まる）
      setShown(Math.round(value * (1 - (1 - t) ** power)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, durationMs, power]);
  return <>{shown}</>;
}

/**
 * 配当の段ごとの数え上げ。大きい段ほど長く回り、終わり際でゆっくり止まる
 * （最後の桁が決まるまでを見せる）。入力は止めない。
 */
const TIER_COUNT: Record<PayoutTierId, { durationMs: number; power: number }> = {
  small: { durationMs: 300, power: 3 },
  mid: { durationMs: 600, power: 3 },
  big: { durationMs: 1600, power: 5 },
  huge: { durationMs: 2200, power: 6 },
  max: { durationMs: 3000, power: 7 },
};

/** 大当たり以上の段（石板ごと光らせる）。それ以外は null */
export function slotHit(dig: SlotDig | undefined): "big" | "huge" | "max" | null {
  if (!dig || dig.missed || dig.find.kind !== "resource") return null;
  const { tier } = dig.find;
  return tier === "big" || tier === "huge" || tier === "max" ? tier : null;
}

/**
 * 告知（採点が返った瞬間に石板がペカッと光る）を出すか。正解で大当たり以上、
 * または標本を掘り当てたとき。大当たりの演出の前段として一瞬だけ光らせる
 */
export function slotFlash(dig: SlotDig | undefined): boolean {
  if (!dig || dig.missed) return false;
  return dig.find.kind === "specimen" || slotHit(dig) !== null;
}

/** 当たりの瞬間に鉱石のかけらを飛び散らせる。数は段ごとに増やす */
function Burst({ color, count, reach }: { color: string; count: number; reach: number }) {
  return (
    <span className="pointer-events-none absolute left-2.5 top-1/2" aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + (i % 2 ? 0.25 : 0);
        const r = reach * (i % 3 === 0 ? 1 : i % 3 === 1 ? 0.7 : 0.85);
        return (
          <motion.span
            key={i}
            className="absolute block h-1.5 w-1.5 rounded-[1px] border border-[var(--mine-outline)]"
            style={{ backgroundColor: color }}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 1 }}
            animate={{
              x: Math.cos(angle) * r,
              y: Math.sin(angle) * r * 0.6,
              opacity: 0,
              rotate: 180 + i * 40,
              scale: 0.6,
            }}
            transition={{ duration: 0.9, ease: "easeOut", delay: 0.05 }}
          />
        );
      })}
    </span>
  );
}

const HIT_STYLE: Record<
  "big" | "huge" | "max",
  { number: string; label: string; burst: number; reach: number }
> = {
  big: { number: "text-xl text-positive", label: "大当たり！", burst: 10, reach: 70 },
  huge: { number: "text-xl text-positive", label: "特大！！", burst: 16, reach: 110 },
  max: { number: "text-xl mine-rainbow", label: "MAX!!!", burst: 24, reach: 160 },
};

/** 大当たり以上の数の拡大率（行の高さは変えずに見た目だけ大きくする） */
const HIT_SCALE: Record<"big" | "huge" | "max", number> = { big: 1.5, huge: 1.8, max: 2.1 };

function tierLabel(tier: PayoutTierId): string {
  return PAYOUT_TIERS.find((t) => t.id === tier)?.label ?? "";
}

function TierCountUp({ value, tier }: { value: number; tier: PayoutTierId }) {
  const { durationMs, power } = TIER_COUNT[tier];
  return <CountUp value={value} durationMs={durationMs} power={power} />;
}

/**
 * 設問の石板の中に出す、その設問で掘ったもの。
 * - 正解・初めての鉱石：「〇〇を手に入れた！ ★★」
 * - 正解・2個目以降：アイコンと名前・星（レア度）と「+532」（大きい数ほど大きく）
 * - 不正解・無回答：0確定。埋まっていた中身を灰色で見せて失わせる（「逃した」）
 * 入力は止めない（押すものも無い）。
 */
export function SlotFind({ dig }: { dig: SlotDig }) {
  const { find, missed } = dig;
  const amount = find.kind === "resource" ? find.amount : 1;

  if (missed) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="mt-1.5 flex h-7 items-center gap-1.5 whitespace-nowrap pl-7 text-ink-3"
        aria-live="polite"
      >
        <span className="tabular-nums text-base">+0</span>
        <span className="text-xs">逃した…</span>
        <span className="opacity-50">
          <OreIcon color={findColor(find)} specimen={find.kind === "specimen"} className="h-4 w-4" />
        </span>
        <span className="text-xs line-through">
          {findName(find)}
          {find.kind === "resource" ? ` ${amount}` : ""}
        </span>
        {find.kind === "specimen" && <Stars count={findRarity(find)} />}
        {find.kind === "resource" && tierLabel(find.tier) && (
          <span className="text-[11px] line-through">{tierLabel(find.tier)}</span>
        )}
      </motion.div>
    );
  }

  // まだ掘れない鉱石（硬い岩盤）：埋まっていた鉱石と要るツルハシを見せ、石炭を少しだけ
  if (find.kind === "resource" && find.blocked) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, x: [0, -3, 3, 0] }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="mt-1.5 flex h-7 items-center gap-1.5 whitespace-nowrap pl-7 text-ink-3"
        aria-live="polite"
      >
        <OreIcon color={find.blocked.ore.color} className="h-4 w-4" />
        <span className="text-xs">
          硬い岩盤（{find.blocked.ore.name}）… {pickaxeName(find.blocked.pickaxe)}が要る
        </span>
        <OreIcon color={find.ore.color} className="h-3.5 w-3.5" />
        <span className="tabular-nums text-sm text-ink-2">+{find.amount}</span>
      </motion.div>
    );
  }

  // 配当の段で見せ方を変える。普通（2桁）は控えめにして、大当たり以上との差を大きくする
  const tier = find.kind === "resource" ? find.tier : null;
  const hit = slotHit(dig);
  const style = hit ? HIT_STYLE[hit] : null;
  const numberClass = style
    ? style.number
    : tier === "mid"
      ? "text-lg text-ink-1"
      : "text-sm text-ink-2";
  // 数は文字の大きさではなく拡大（transform）で大きく見せる。行の高さを変えない
  // （石板が伸びて下の回答中の欄が動くのを防ぐ）
  const number =
    find.kind === "resource" ? (
      <motion.span
        className={`inline-block origin-left tabular-nums leading-none ${numberClass}`}
        initial={{ scale: 1 }}
        animate={{ scale: hit ? HIT_SCALE[hit] : 1 }}
        transition={{ duration: 0.4, ease: "easeOut", delay: hit ? 0.1 : 0 }}
      >
        +<TierCountUp value={amount} tier={find.tier} />
      </motion.span>
    ) : null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={hit ? { opacity: 1, x: [0, -5, 5, -4, 4, -2, 0] } : { opacity: 1 }}
      transition={{ duration: hit ? 0.55 : 0.2, ease: "easeOut" }}
      className="relative mt-1.5 flex h-7 items-center gap-1.5 whitespace-nowrap pl-7"
      aria-live="polite"
    >
      {style && <Burst color={findColor(find)} count={style.burst} reach={style.reach} />}
      <OreIcon
        color={findColor(find)}
        specimen={find.kind === "specimen"}
        className={hit ? "h-6 w-6" : tier === "mid" ? "h-5 w-5" : "h-4 w-4"}
      />
      {style && (
        <motion.span
          initial={{ opacity: 0, scale: 2.4, rotate: -14 }}
          animate={{ opacity: 1, scale: 1, rotate: -6 }}
          transition={{ duration: 0.35, ease: "easeOut", delay: 0.2 }}
          className={`rounded px-1.5 text-xs tracking-wider ${
            hit === "max" ? "mine-rainbow-bg text-accent-ink" : "bg-positive text-accent-ink"
          }`}
        >
          {style.label}
        </motion.span>
      )}
      {find.isNew ? (
        <>
          <span className="text-sm text-ink-1">{findName(find)}を手に入れた！</span>
          <Stars count={findRarity(find)} />
        </>
      ) : (
        <>
          <span className="text-xs text-ink-3">{findName(find)}</span>
          <Stars count={findRarity(find)} />
        </>
      )}
      {number}
    </motion.div>
  );
}

/**
 * 結果発表の採掘パネル。このセットで掘ったものの合計を見せる。保留が残って
 * いれば（演出中に正解が重なったぶん）ここで続きを1振りずつ掘り、1振りごとに当たり（初めてなら「〇〇を手に入れた！ ★★」、2個目以降は
 * アイコンと「+15」）が出る。中身は坑道に先に埋まっていて、振りはそれを
 * 開けていくだけ（lib/mining.ts）。下には、このセットで掘った資源の合計が積み上がる。
 */
export function MinePanel({ mine }: { mine: MineView }) {
  const { finds } = mine;
  const latest = finds[finds.length - 1];

  const totals = RESOURCE_ORES.map((ore) => ({
    ore,
    count: finds.reduce(
      (sum, f) => sum + (f.kind === "resource" && f.ore.id === ore.id ? f.amount : 0),
      0,
    ),
  })).filter((t) => t.count > 0);
  const specimensFound = finds.filter((f) => f.kind === "specimen");

  return (
    <div className="prompt-card mb-3 p-3">
      <div className="flex items-center gap-3">
        <Miner swinging={mine.swingCount > 0} swingKey={mine.swingCount} className="h-12 w-9" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-ink-3">
            <span>
              <span className="tabular-nums text-sm text-ink-1">地下 {mine.depth}m</span>
              <span className="ml-2">{mine.stratumName}</span>
            </span>
            <SwingLamps count={mine.pendingSwings} />
          </div>
          <div className="mt-1 min-h-[3.25rem]">
            <AnimatePresence mode="wait" initial={false}>
              {latest ? (
                <LatestFind key={finds.length} find={latest} />
              ) : (
                <motion.div
                  key="idle"
                  className="py-3 text-[11px] text-ink-3"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                >
                  {mine.pendingSwings > 0 ? "掘り始める…" : "正解するとその場で1振り掘る"}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {(totals.length > 0 || specimensFound.length > 0) && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-2 text-xs text-ink-3">
          {totals.map(({ ore, count }) => (
            <span key={ore.id} className="flex items-center gap-1">
              <OreIcon color={ore.color} className="h-3.5 w-3.5" />
              {ore.name}
              <motion.span
                key={count}
                initial={{ scale: 1.4 }}
                animate={{ scale: 1 }}
                className="inline-block tabular-nums text-ink-1"
              >
                +{count}
              </motion.span>
            </span>
          ))}
          {specimensFound.map((f, i) =>
            f.kind === "specimen" ? (
              <span key={`${f.specimen.id}-${i}`} className="flex items-center gap-1">
                <OreIcon color={f.specimen.color} specimen className="h-3.5 w-3.5" />
                {f.specimen.name}
              </span>
            ) : null,
          )}
        </div>
      )}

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

/**
 * 出題中だけ坑道の BGM を流す。自動再生の制限があるので、最初のキー入力・タップで
 * 音を起こしてから流す（効果音もこれで鳴るようになる）。画面を離れたら止める。
 */
export function MineAudio() {
  useEffect(() => {
    const wake = () => {
      unlockMineAudio();
      // resume は非同期なので、起きるのを少し待ってから流す
      window.setTimeout(startBgm, 120);
    };
    window.addEventListener("keydown", wake);
    window.addEventListener("pointerdown", wake);
    wake();
    return () => {
      window.removeEventListener("keydown", wake);
      window.removeEventListener("pointerdown", wake);
      stopBgm();
    };
  }, []);
  return null;
}
