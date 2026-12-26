"use client";

import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  isCanaryEnabled,
  playCanary,
  playOmenStep,
  startBgm,
  stopBgm,
  unlockMineAudio,
} from "@/lib/mineSound";
import { comboStage, isComboMilestone } from "@/lib/combo";
import {
  CANARY_SONG_MS,
  canaryState,
  formatCanaryRemaining,
  resumeCanary,
} from "@/lib/canaryTimer";
import { DrillIcon, PickaxeArt } from "../village/VillageArt";
import type { VillageGoal } from "@/lib/villageGoal";
import { formatAmount } from "@/lib/amountFormat";
import { findDisplayRank, rarityLook, starDelaySec, type RarityRank } from "@/lib/rarity";

import {
  FeverEvent,
  Find,
  OmenStep,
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
  /** 天井（標本確定）まであと何振りか。0 なら次の問題で確定。天井を切っていれば null */
  ceilingLeft: number | null;
  /** 熱ゲージ・確変を使うか（設定で切っていれば札を出さない） */
  heatEnabled: boolean;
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
  /**
   * いま答えている設問のステップアップ予告（lib/mining.ts の omenSteps）。炭鉱夫の足元の、
   * これから掘る鉱石の色で見せ、答えている間に時間とともに段が上がる。空なら何も出さない
   */
  omenSteps: OmenStep[];
  /** 設問ごとに変わる値。変わるたびに次の鉱石が下から上がってくる */
  omenKey: number;
  /** 連続正解数（lib/combo.ts）。3連から炭鉱夫の頭の上に「N連」の札を出す。省略は0 */
  combo?: number;
  /**
   * 集落の次の目標（ツルハシ → ドリル）と、その費用の貯まり具合（0〜1）。
   * 全部済んだ・施設と経済がオフなら null（lib/villageGoal.ts）
   */
  villageGoal: VillageGoal | null;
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
 * 炭鉱夫の頭の上に止まったカナリア（ポモドーロのタイマー）。25分ごとにその場で
 * 羽ばたいて跳ねながらさえずり、また止まる。画面の札や文字は出さない（絵だけで知らせる）。
 * 鳴くだけで出題も入力も止めない。休むかどうかは本人が決める。
 * 出題画面を5分以上離れていたら休憩とみなし、戻ったときに最初から数え直す
 * （数え始めはモジュールに置き、画面を行き来しても続きから数える）。
 */
let canaryStartedAt: number | null = null;
let canaryLeftAt: number | null = null;
/** もう鳴いた回数。数え直したら 0 に戻す */
let canaryHeard = 0;

function resumeCanaryClock(now: number) {
  const next = resumeCanary(canaryStartedAt, canaryLeftAt, now);
  if (next !== canaryStartedAt) canaryHeard = 0;
  canaryStartedAt = next;
  canaryLeftAt = null;
}

/** 鳴いているあいだの動き（頭の上で羽ばたいて跳ね、また止まる）。CANARY_SONG_MS に合わせる */
const CANARY_FLIGHT = {
  x: [0, -2, 2, -1, 2, -1, 1, 0],
  y: [0, -10, -6, -12, -7, -11, -5, 0],
  times: [0, 0.08, 0.18, 0.35, 0.55, 0.75, 0.9, 1],
};

function CanaryBird({ flying }: { flying: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className="h-6 w-6 overflow-visible" aria-hidden>
      <path
        d="M6 13.5q0-4 4-4.5q1-2.5 3-1.5q1.5.8.5 2.5l1.8.6-1.9.6q-.5 3.3-4.4 3.3z"
        fill="#f5d33b"
        stroke="#111"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <circle cx="12.6" cy="9" r="0.6" fill="#111" />
      <path d="M6.2 13l-2 1.5" stroke="#111" strokeWidth="0.9" />
      {/* 羽。飛んでいるあいだだけ羽ばたく */}
      <motion.path
        d="M8 11.5q2.5-3 5 0"
        fill="#e8b93a"
        stroke="#111"
        strokeWidth="0.8"
        style={{ originX: "10.5px", originY: "11.5px" }}
        animate={flying ? { scaleY: [1, -1.4, 1] } : { scaleY: 1 }}
        transition={flying ? { duration: 0.18, repeat: Infinity } : { duration: 0.1 }}
      />
      {flying && (
        <motion.text
          x="15"
          y="5"
          fontSize="6"
          fill="#111"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: [0, 1, 0], y: [4, -2, -6] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: 0.5 }}
        >
          ♪
        </motion.text>
      )}
    </svg>
  );
}

function Canary() {
  const [now, setNow] = useState(() => Date.now());
  const [enabled] = useState(isCanaryEnabled);

  useEffect(() => {
    if (!enabled) return;
    resumeCanaryClock(Date.now());
    const first = window.setTimeout(() => setNow(Date.now()), 0);
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        canaryLeftAt = Date.now();
      } else {
        resumeCanaryClock(Date.now());
        setNow(Date.now());
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisibility);
      canaryLeftAt = Date.now();
    };
  }, [enabled]);

  const state = canaryStartedAt === null ? null : canaryState(canaryStartedAt, now);
  const songs = state?.songs ?? 0;

  // 鳴いた回数が増えた瞬間にだけさえずる（画面を行き来しても鳴き直さない）
  useEffect(() => {
    if (!enabled || songs <= canaryHeard) return;
    canaryHeard = songs;
    playCanary();
  }, [enabled, songs]);

  if (!enabled || !state) return null;
  const label = state.singing ? "カナリアが鳴いた" : `カナリア ${formatCanaryRemaining(state.remainingMs)}`;
  return (
    // ヘルメットの上に止まる（炭鉱夫の絵の座標に合わせた位置）
    <motion.div
      className="absolute left-[10px] top-[-7px]"
      role="timer"
      aria-label={label}
      title={label}
      animate={state.singing ? { x: CANARY_FLIGHT.x, y: CANARY_FLIGHT.y } : { x: 0, y: 0 }}
      transition={
        state.singing
          ? { duration: CANARY_SONG_MS / 1000, times: CANARY_FLIGHT.times, ease: "easeInOut" }
          : { duration: 0.4 }
      }
    >
      <CanaryBird flying={state.singing} />
    </motion.div>
  );
}

/**
 * 天井（標本確定）までの残り振り数。近いほど目立たせる（目標勾配）。
 * 届いたら「標本確定」を出す。
 */
function CeilingCounter({ left }: { left: number }) {
  if (left <= 0) {
    return <span className="mine-rainbow tabular-nums">天井！宝石確定</span>;
  }
  return (
    <span className={`tabular-nums ${left <= 10 ? "text-accent" : ""}`}>
      天井 あと {left} 振り
    </span>
  );
}

/** 熱ゲージ。正解で1目盛り進み、減らない。「あと N 問で満タン」を添える */
function HeatGauge({ heat, max }: { heat: number; max: number }) {
  const left = max - heat;
  return (
    <span className="flex items-center gap-1" role="img" aria-label={`熱 ${heat} / ${max}`}>
      <span>熱</span>
      <span className="relative h-1.5 w-10 overflow-hidden rounded-full bg-line">
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-accent transition-[width] duration-300"
          style={{ width: `${(heat / max) * 100}%` }}
        />
      </span>
      <span className={`tabular-nums ${left <= 3 ? "text-accent" : ""}`}>
        あと {left} 問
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
          className="pointer-events-none absolute inset-x-0 top-8 z-10 flex justify-center"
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

/**
 * 石板の列の上の帯（出題欄の上の余白）に並べる札。細い坑道には収まらない
 * 進み具合（天井まで・熱ゲージ／確変）と確変の一言をここに出す。押すものは無い。
 */
function MineHud({ mine, end }: { mine: MineView; end?: ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute left-3 top-1.5 flex items-center gap-1 whitespace-nowrap text-[11px] text-ink-3"
      style={{ right: MINE_COLUMN_PX + 8 }}
    >
      {mine.ceilingLeft !== null && (
        <span className="rounded-md bg-surface-1 px-1.5 py-1">
          <CeilingCounter left={mine.ceilingLeft} />
        </span>
      )}
      {/* 熱ゲージ（確変中は残り問題数）。減らないので、満タンまでの近さだけを見せる */}
      {mine.heatEnabled && (
        <span className="rounded-md bg-surface-1 px-1.5 py-1">
          {mine.fever ? (
            <span className="mine-rainbow tabular-nums">
              確変 残{mine.feverLeft}問{mine.feverChain > 1 ? `・${mine.feverChain}連` : ""}
            </span>
          ) : (
            <HeatGauge heat={mine.heat} max={mine.heatMax} />
          )}
        </span>
      )}
      {/* 集落の次の目標（ツルハシ → ドリル）までの貯まり具合（絵と %）。いつも少し足りない状態を見せる。
          ツルハシを最上段まで上げても、ドリルへ目標を続ける（集落の話が出題画面から消えないように） */}
      {mine.villageGoal && (
        <span
          className="flex items-center gap-0.5 rounded-md bg-surface-1 px-1.5 py-0.5"
          title={`${mine.villageGoal.name}まで`}
        >
          {mine.villageGoal.kind === "pickaxe" ? (
            <PickaxeArt level={mine.villageGoal.level} className="h-4 w-4" />
          ) : (
            <DrillIcon className="h-4 w-4" />
          )}
          <span className="tabular-nums text-ink-2">
            {Math.floor(mine.villageGoal.progress * 100)}%
          </span>
        </span>
      )}
      <FeverBanner notice={mine.feverNotice} />
      {/* 右端に寄せる札（学習の進み具合など。呼び出し側が渡す） */}
      {end && <div className="ml-auto min-w-0">{end}</div>}
    </div>
  );
}

/**
 * 出題画面の背景。画面全体を坑道にする（UI の枠の中に地層を置かない）。
 * 地表（MineColumn が書き込む --surface-y）より上が空、下が地層。
 * 掘り進むと地表が上へ抜け、画面全体が地層になる。押せるものは置かない
 */
export function MineWorld() {
  return (
    <div aria-hidden className="mine-world pointer-events-none absolute inset-0">
      <div
        className="mine-surface absolute inset-x-0 top-0"
        style={{
          height: "max(0px, calc(var(--surface-y, 0px) + 8px))",
          transition: "height 0.45s cubic-bezier(0.22,1,0.36,1), background-color 30s linear",
        }}
      >
        <div className="mine-grass-strip absolute inset-x-0 bottom-0 h-2" />
      </div>
    </div>
  );
}

/** 1ブロック掘るごとに地面が上へずれる量（px） */
const BLOCK_PX = 12;
/** 炭鉱夫の足元の位置が測れないあいだの仮置き（px） */
const FALLBACK_FLOOR_PX = 160;
/** 炭鉱夫の絵の高さ（px） */
const MINER_HEIGHT_PX = 70;
/** 地表の位置が測れないあいだの仮置き（px） */
const FALLBACK_SURFACE_PX = 40;
/** 坑道の幅（炭鉱夫1人ぶん）。石板の列はこのぶん右を空ける */
export const MINE_COLUMN_PX = 52;

/**
 * 深さごとの地層の見た目（色だけの飾り。図鑑の地層＝岩盤の解放とは別）。
 * tone は地面と縦穴の壁、slab（ライト/ダーク）は設問の石板の色。出題UIも同じ地層の色に揃える。
 * 石板は文字が乗るので、粘板岩の灰色と同じ明るさのまま色味だけ寄せる（コントラストを保つ）。
 */
const LAYER_BANDS = [
  { from: 0, name: "表土", tone: "var(--mine-dirt)", slab: "#c8c5c4", slabDark: "#363739" },
  { from: 60, name: "粘土層", tone: "#8a5b4f", slab: "#d2bdb7", slabDark: "#403336" },
  { from: 160, name: "砂岩層", tone: "#a07f5a", slab: "#d3c7b0", slabDark: "#3e382d" },
  { from: 320, name: "石灰岩層", tone: "#8f8b80", slab: "#cbcac2", slabDark: "#383a36" },
  { from: 560, name: "花崗岩層", tone: "#6f6a72", slab: "#c5c2cc", slabDark: "#37353f" },
  { from: 900, name: "玄武岩層", tone: "#4a4650", slab: "#c0bfca", slabDark: "#302f3a" },
];

function layerAt(depth: number) {
  let band = LAYER_BANDS[0];
  for (const b of LAYER_BANDS) if (depth >= b.from) band = b;
  return band;
}

/** 出題欄（縦穴の壁と石板）を、いま掘っている地層の色に揃える CSS 変数 */
export function layerVars(depth: number): React.CSSProperties {
  const l = layerAt(depth);
  return {
    "--layer-tone": l.tone,
    "--layer-slab": l.slab,
    "--layer-slab-dark": l.slabDark,
  } as React.CSSProperties;
}

/** el の上端から container の上端までの距離。offsetTop で測るので送りの transform に引きずられない */
function offsetWithin(el: HTMLElement, container: HTMLElement): number | null {
  let top = 0;
  let node: HTMLElement | null = el;
  while (node && node !== container) {
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return node === container ? top : null;
}

interface ColumnLayout {
  /** 地表（掘る前の草の上端）の高さ：いちばん上の石板の上端。石板は最初から地面の中に埋まっている */
  surface: number;
  /** 炭鉱夫の足元の高さ：出題枠の縦の真ん中 */
  feet: number;
  /** 坑道の高さ（地面の小石を描く範囲） */
  height: number;
}

/**
 * 坑道の寸法を石板の列から測る。回答中の欄は、フォーカスのある欄、なければ
 * まだ確定していない最後の欄、それも無ければいちばん下の欄。
 */
function measureColumn(column: HTMLElement): ColumnLayout | null {
  const container = column.parentElement;
  if (!container) return null;
  const first = container.querySelector<HTMLElement>("ol > li");
  // 4択では回答欄（入力欄）が無いので、石板があれば測る
  if (!first) return null;
  const surface = offsetWithin(first, container);
  if (surface === null) return null;
  // 炭鉱夫は石板（回答中の欄）には連動させず、見えている枠の縦の真ん中に立たせる。
  // 枠が送られても（scroll）container 自体が動くので、画面上の位置から測り直す
  const viewport = container.closest<HTMLElement>("[data-quiz-viewport]");
  if (!viewport) return null;
  const vp = viewport.getBoundingClientRect();
  const box = container.getBoundingClientRect();
  const center = vp.top + vp.height / 2 - box.top;
  const feet = Math.round(
    Math.min(Math.max(center + MINER_HEIGHT_PX / 2, MINER_HEIGHT_PX), container.offsetHeight),
  );
  return { surface, feet, height: container.offsetHeight };
}

/** 0〜1 の疑似乱数（番号から決まる。地層の小石を不規則に、でも毎回同じ場所に置く） */
function hash01(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

const STONE_ROW_PX = 15;
const STONE_TONES = [
  "rgba(255,255,255,0.16)",
  "rgba(0,0,0,0.2)",
  "var(--mine-pebble)",
  "rgba(0,0,0,0.12)",
];

/**
 * 地層に混じる小石と筋。地表からの距離（行）ごとに、位置・大きさ・形・色を疑似乱数で
 * 散らす（等間隔・同じ形・同じ線上に並ばない）。地面と一緒に上へ流れるよう、
 * 地表の高さ（groundTop）で全体を動かす。
 */
function GroundStones({
  groundTop,
  height,
  transition,
}: {
  groundTop: number;
  height: number;
  transition: string;
}) {
  const first = Math.max(0, Math.floor(-groundTop / STONE_ROW_PX) - 1);
  const last = Math.ceil((height - groundTop) / STONE_ROW_PX);
  const items: React.ReactNode[] = [];
  for (let r = first; r <= last; r++) {
    const seed = r * 11;
    // 筋：ところどころに、長さも高さもばらばらな波線
    if (hash01(seed + 9) < 0.2) {
      const y = r * STONE_ROW_PX + hash01(seed + 10) * 12;
      const x1 = hash01(seed + 8) * 20;
      const x2 = x1 + 14 + hash01(seed + 7) * 30;
      items.push(
        <path
          key={`l${r}`}
          d={`M${x1} ${y}q${(x2 - x1) / 4} -2 ${(x2 - x1) / 2} 0t${(x2 - x1) / 2} 0`}
          fill="none"
          stroke="rgba(0,0,0,0.14)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />,
      );
    }
    // 小石：行ごとに 0〜2 個。大きさ 2〜8px、多角形の頂点も揺らす
    for (let k = 0; k < 2; k++) {
      const sd = seed + k * 4;
      if (hash01(sd + 1) > (k === 0 ? 0.6 : 0.3)) continue;
      const cx = 2 + hash01(sd + 2) * (MINE_COLUMN_PX - 4);
      const cy = r * STONE_ROW_PX + hash01(sd + 3) * STONE_ROW_PX;
      const size = 1.8 + hash01(sd + 4) ** 2 * 6.5;
      const sides = 5 + Math.floor(hash01(sd + 5) * 3);
      const rot = hash01(sd + 6) * Math.PI;
      const pts = Array.from({ length: sides }, (_, i) => {
        const a = rot + (i / sides) * Math.PI * 2;
        const rad = size * (0.65 + hash01(sd * 31 + i + 1) * 0.55);
        return `${(cx + Math.cos(a) * rad * 1.15).toFixed(1)},${(cy + Math.sin(a) * rad * 0.8).toFixed(1)}`;
      }).join(" ");
      items.push(
        <polygon
          key={`s${r}-${k}`}
          points={pts}
          fill={STONE_TONES[Math.floor(hash01(sd + 7) * STONE_TONES.length)]}
        />,
      );
    }
  }
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
      width={MINE_COLUMN_PX}
      height={height}
    >
      <g style={{ transform: `translateY(${groundTop}px)`, transition: `transform ${transition}` }}>
        {items}
      </g>
    </svg>
  );
}

/** 予告の鉱石の色（面・明るい面・縁） */
const OMEN_ORE: Record<"crack" | "glow" | "gold" | "rainbow", { fill: string; lit: string; edge: string }> = {
  crack: { fill: "#6b6f78", lit: "#8a8f99", edge: "#2a2d33" },
  glow: { fill: "#e9eef2", lit: "#ffffff", edge: "#8d99a5" },
  gold: { fill: "#e8b923", lit: "#ffe27a", edge: "#8a5e0a" },
  rainbow: { fill: "url(#omen-rainbow)", lit: "rgba(255,255,255,0.6)", edge: "#4a3a66" },
};

/** 地面に埋まった、予告色の鉱石（原石のかたまり）。形は四角ではなく不揃いな塊 */
function OmenOre({ omen }: { omen: "crack" | "glow" | "gold" | "rainbow" }) {
  const c = OMEN_ORE[omen];
  return (
    <svg viewBox="0 0 44 30" width="44" height="30" aria-hidden>
      <defs>
        <linearGradient id="omen-rainbow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff4d4d" />
          <stop offset="0.25" stopColor="#ffb020" />
          <stop offset="0.5" stopColor="#3ddc84" />
          <stop offset="0.75" stopColor="#3da5ff" />
          <stop offset="1" stopColor="#a35cff" />
        </linearGradient>
      </defs>
      {/* 塊の本体 */}
      <path
        d="M3 21L8 10L15 6L21 2L28 7L36 8L41 16L38 25L28 28L12 28Z"
        fill={c.fill}
        stroke={c.edge}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* 光の当たる面 */}
      <path d="M8 10L15 6L21 2L24 12L13 15Z" fill={c.lit} opacity="0.55" />
      <path d="M24 12L28 7L36 8L33 15Z" fill={c.lit} opacity="0.3" />
      {omen === "crack" && (
        <path
          d="M22 3l-3 8 5 3-4 7 3 6M19 11l-7 2M24 14l8 1"
          fill="none"
          stroke={c.edge}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

/**
 * ステップアップ予告のいまの段（omenSteps の添字）。問題が出た瞬間は 0 で、
 * 各段の atMs が来るたびに1つ上がり、そのたびに小さな音を鳴らす。予告なしなら -1。
 * 設問が替わる（key・steps が変わる）と最初から数え直す。
 */
function useOmenStage(steps: OmenStep[], key: number): number {
  const [reached, setReached] = useState<{ steps: OmenStep[]; key: number; stage: number }>({
    steps,
    key,
    stage: 0,
  });
  useEffect(() => {
    const timers = steps.slice(1).map((step, i) =>
      window.setTimeout(() => {
        setReached({ steps, key, stage: i + 1 });
        playOmenStep(step.omen);
      }, step.atMs),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [steps, key]);
  if (steps.length === 0) return -1;
  return reached.steps === steps && reached.key === key ? reached.stage : 0;
}

/**
 * 石板の列の右に立てる、縦長の坑道の断面。上が地上で、下へ縦穴が続く。
 * 石板は最初から地面の中（地表はいちばん上の石板の上端）に埋まっていて、
 * 炭鉱夫はいつも回答中の石板の横（回答欄の高さ）に立つ。1振りごとに1ブロック
 * 潜り、潜ったぶん地面のほうが上へ流れる。石板も答えるたびに上へ流れるので、
 * 坑道と石板が同じ向きに動き、答える場所・答え合わせ・掘る演出が画面の同じ
 * 高さにまとまる（視線を上下に往復させない）。深くなるほど暗く、地層の色も
 * 変わる。入力は止めない（見せるだけ）。
 *
 * 親（石板の列を包む枠）は position: relative にしておくこと。
 */
export function MineColumn({ mine, hudEnd }: { mine: MineView; hudEnd?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<ColumnLayout | null>(null);

  useLayoutEffect(() => {
    const column = ref.current;
    const container = column?.parentElement;
    if (!column || !container) return;
    const update = () => {
      const next = measureColumn(column);
      if (!next) return;
      setLayout((prev) =>
        prev &&
        prev.surface === next.surface &&
        prev.feet === next.feet &&
        prev.height === next.height
          ? prev
          : next,
      );
    };
    update();
    const resize = new ResizeObserver(update);
    resize.observe(container);
    const mutation = new MutationObserver(update);
    mutation.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ["readonly"] });
    container.addEventListener("focusin", update);
    // 枠が送られる（スクロール）と container の位置が変わるので測り直す
    const viewport = container.closest<HTMLElement>("[data-quiz-viewport]");
    viewport?.addEventListener("scroll", update);
    if (viewport) resize.observe(viewport);
    return () => {
      resize.disconnect();
      mutation.disconnect();
      container.removeEventListener("focusin", update);
      viewport?.removeEventListener("scroll", update);
    };
  }, []);

  const minerFeet = layout?.feet ?? FALLBACK_FLOOR_PX;
  const dug = mine.depth * BLOCK_PX;
  // 炭鉱夫は回答中の欄の横に置いたまま、掘ったぶん地面（地表）を上へ流す
  const groundTop = (layout?.surface ?? FALLBACK_SURFACE_PX) - dug;
  const layer = layerAt(mine.depth);
  const darkness = Math.min(0.45, mine.depth / 1500);
  const move = "top 0.45s cubic-bezier(0.22,1,0.36,1), height 0.45s cubic-bezier(0.22,1,0.36,1), background-position 0.45s cubic-bezier(0.22,1,0.36,1)";
  const holeTop = Math.max(0, groundTop + 8);
  const omenStage = useOmenStage(mine.omenSteps, mine.omenKey);
  const omen = omenStage >= 0 ? mine.omenSteps[omenStage].omen : null;

  // 地表の位置を出題画面（.quiz-shell）に書き込む。画面全体の空と地層（MineWorld）は
  // これで切り替わる。掘り進むと地表が上へ抜け、画面全体が地層になる
  useLayoutEffect(() => {
    const container = ref.current?.parentElement;
    const shell = ref.current?.closest<HTMLElement>(".quiz-shell");
    if (!container || !shell) return;
    const y =
      container.getBoundingClientRect().top - shell.getBoundingClientRect().top + groundTop;
    shell.style.setProperty("--surface-y", `${Math.round(y)}px`);
  }, [groundTop, layout]);
  useEffect(() => {
    const shell = ref.current?.closest<HTMLElement>(".quiz-shell");
    return () => {
      shell?.style.removeProperty("--surface-y");
    };
  }, []);

  return (
    <>
      {/* 石板の列の上（地上の帯）に、坑道の進み具合の札を並べる */}
      <MineHud mine={mine} end={hudEnd} />
    <div
      ref={ref}
      className="mine-surface absolute inset-y-0 right-0 overflow-hidden"
      style={{ width: MINE_COLUMN_PX }}
      aria-label="採掘"
      data-fever={mine.fever ? "" : undefined}
    >
      {/* 雲（地上が見えているあいだだけ） */}
      {groundTop > 40 && (
        <span
          className="absolute left-1.5 h-3 w-8 rounded-full"
          style={{ top: Math.max(4, groundTop - 70), backgroundColor: "var(--mine-cloud)", transition: `${move}, background-color 30s linear` }}
        />
      )}
      {/* 地面。上端が地表で、下へは模様を流して無限に続ける */}
      <div
        className="mine-ground absolute inset-x-0 bottom-0"
        style={{
          top: Math.max(-8, groundTop),
          backgroundColor: `var(--world-ground, ${layer.tone})`,
          backgroundPosition: `0 ${groundTop}px`,
          transition: `${move}, background-color 1.2s`,
        }}
      >
        {groundTop > -8 && <div className="mine-grass-strip absolute inset-x-0 top-0 h-2" />}
      </div>
      {/* 地層に混じる小石と筋（不規則。地面と一緒に上へ流れる） */}
      <GroundStones groundTop={groundTop} height={layout?.height ?? 600} transition={move.split(", ")[0].replace("top ", "")} />
      {/* 掘った縦穴（炭鉱夫の背後の暗い筒） */}
      <div
        className="mine-hole absolute left-1/2 w-[47px] -translate-x-1/2"
        style={{ top: holeTop, height: Math.max(0, minerFeet - holeTop), transition: move }}
      />
      {/* 深くなるほど暗く。炭鉱夫のヘルメットの灯りだけが残る */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% ${minerFeet - 58}px, transparent 0 40px, rgba(0,0,0,${darkness}) 100px)`,
          transition: "background 0.45s",
        }}
      />
      {/* 深さと地層。細い坑道に収まるよう2段に積む */}
      <div className="absolute inset-x-1 top-1.5 flex flex-col items-center rounded-md bg-surface-1 px-0.5 py-0.5 text-center text-[10px] leading-tight text-ink-3">
        <span className="tabular-nums text-ink-2">{mine.depth}m</span>
        {mine.depth > 0 && <span className="whitespace-nowrap">{layer.name}</span>}
      </div>
      {/* 予告：炭鉱夫が進む先の地面に埋まった鉱石が、問題をこなすごとに下から上がってくる。外れの予告（ガセ）も同じ。
          答えている間に段が上がり（ヒビ → 光る → 金色、虹色は1段飛ばし）、上がるたびに小さく跳ねる */}
      <AnimatePresence>
        {omen && (
          <motion.div
            key={mine.omenKey}
            className="mine-omen-ore"
            data-omen={omen}
            style={{ top: minerFeet + 1 }}
            initial={{ y: 40, opacity: 0, scale: 0.8 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -26, opacity: 0, transition: { duration: 0.3 } }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            aria-hidden
          >
            <motion.div
              key={omenStage}
              initial={omenStage === 0 ? false : { scale: 1, y: 0 }}
              animate={omenStage === 0 ? undefined : { scale: [1, 1.14, 1], y: [0, -3, 0] }}
              transition={{ duration: 0.28, ease: "easeOut" }}
            >
              <OmenOre omen={omen} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* 炭鉱夫は回答中の石板の横に立ち、採点が返るたびにその場で1振りして1ブロック潜る */}
      <div
        className="absolute left-1/2 -translate-x-1/2"
        style={{ top: minerFeet - 70, transition: move }}
      >
        <Miner
          swinging={mine.swingCount > 0}
          swingKey={mine.swingCount}
          className="h-[70px] w-[47px]"
        />
        <Canary />
      </div>
      {/* 連続正解の札。炭鉱夫の頭の上に出し、炭鉱夫と一緒に動く */}
      <div
        className="pointer-events-none absolute inset-x-0 flex justify-center"
        style={{ top: minerFeet - 70 - 24, transition: move }}
      >
        <ComboBadge combo={mine.combo ?? 0} />
      </div>
    </div>
    </>
  );
}

/** 札の段ごとの見た目（3連〜・5連〜・10連〜・20連〜） */
const COMBO_STYLE: Record<1 | 2 | 3 | 4, string> = {
  1: "bg-surface-1 text-ink-2",
  2: "bg-accent text-accent-ink",
  3: "mine-combo-gold text-[#3a2a00]",
  4: "mine-rainbow-bg text-accent-ink",
};

/**
 * 連続正解の「N連」の札（lib/combo.ts）。正解で数が伸びるたびにポンと跳ね、
 * 節目（5・10・20連…）では大きく跳ねて「！」を付ける。外したら消える。
 * 見せるだけで、押すものも待ちも無い。
 */
function ComboBadge({ combo }: { combo: number }) {
  const stage = comboStage(combo);
  const milestone = isComboMilestone(combo);
  return (
    <AnimatePresence>
      {stage > 0 && (
        <motion.span
          key={combo}
          className={`whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] tabular-nums leading-tight ${COMBO_STYLE[stage as 1 | 2 | 3 | 4]}`}
          initial={{ scale: milestone ? 2 : 1.35, y: milestone ? -6 : -2 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.2 } }}
          transition={{ type: "spring", stiffness: 520, damping: milestone ? 12 : 20 }}
          aria-label={`${combo}連続正解`}
        >
          {combo}連{milestone ? "！" : ""}
        </motion.span>
      )}
    </AnimatePresence>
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

/**
 * レア度の星。数がそのままレア度。rank を渡すとその格の色で塗り、
 * pop なら採点が返ったあと1つずつ点く（ガチャの「★が増えていく」間。lib/rarity.ts）
 */
function Stars({
  count,
  rank,
  pop = false,
  optional = false,
  folded = false,
}: {
  count: number;
  rank?: RarityRank;
  pop?: boolean;
  /** 狭い石板で畳んでよい（大当たり以上の数に幅を回す） */
  optional?: boolean;
  folded?: boolean;
}) {
  const look = rank ? rarityLook(rank) : null;
  return (
    <span
      data-optional={optional ? "" : undefined}
      className={`shrink-0 tracking-[0.1em] ${look ? (look.rainbow ? "mine-rainbow" : "") : "text-accent"} ${
        folded ? "max-w-0 overflow-hidden" : ""
      }`}
      style={look && !look.rainbow ? { color: look.color } : undefined}
      aria-label={`レア度 ${count}`}
    >
      {pop
        ? Array.from({ length: count }, (_, i) => (
            <motion.span
              key={i}
              className="inline-block"
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: [0, 1.7, 1] }}
              transition={{ duration: 0.28, ease: "easeOut", delay: starDelaySec(i) }}
              style={
                look && look.pillar && i === count - 1
                  ? { filter: `drop-shadow(0 0 4px ${look.color})` }
                  : undefined
              }
            >
              ★
            </motion.span>
          ))
        : "★".repeat(count)}
    </span>
  );
}

/**
 * 格の札（N / R / SR / SSR / UR）。行の先頭に並べ、濃い地の色に白い文字（UR は虹色の地に黒い文字）で
 * 石板の灰色の上でも読めるようにする。星が点き終わる頃にポンと押す
 */
function RarityBadge({ rank }: { rank: RarityRank }) {
  const look = rarityLook(rank);
  return (
    <motion.span
      className={`shrink-0 rounded-sm px-1 text-center text-[13px] leading-[18px] tracking-tight ${
        look.rainbow ? "mine-rainbow-bg" : ""
      }`}
      style={{
        minWidth: "1.75rem",
        backgroundColor: look.rainbow ? undefined : look.chip,
        color: look.chipInk,
        // 太字のウェイトは読み込んでいない（合成ボールドで字形が崩れる。tests/typography）ので、
        // 文字の縁を同じ色でなぞって太く見せる
        WebkitTextStroke: `0.9px ${look.chipInk}`,
        paintOrder: "stroke fill",
        boxShadow: `0 0 0 1.5px var(--mine-outline)${rank >= 3 ? `, 0 0 8px 1px ${look.color}` : ""}`,
      }}
      initial={{ opacity: 0, scale: 2.4 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.26, ease: "easeOut", delay: rank >= 3 ? starDelaySec(rank - 1) : 0 }}
      aria-label={`レアリティ ${look.label}`}
    >
      {look.label}
    </motion.span>
  );
}

/** 光の柱：鉱石から上へ立ちのぼり、消える（SR 以上。色で格が分かる）。鉱石のアイコンの中に置く */
function RarityPillar({ rank }: { rank: RarityRank }) {
  const look = rarityLook(rank);
  if (!look.pillar) return null;
  return (
    <motion.span
      className={`pointer-events-none absolute bottom-1/2 left-1/2 -ml-3 block w-6 origin-bottom rounded-t-full ${
        look.rainbow ? "mine-rainbow-bg" : ""
      }`}
      style={{
        height: rank >= 5 ? 168 : rank >= 4 ? 128 : 88,
        background: look.rainbow ? undefined : `linear-gradient(0deg, ${look.color}, ${look.color}00)`,
        maskImage: look.rainbow ? "linear-gradient(0deg, #000, transparent)" : undefined,
        WebkitMaskImage: look.rainbow ? "linear-gradient(0deg, #000, transparent)" : undefined,
        filter: `blur(${rank >= 4 ? 2 : 1}px)`,
      }}
      initial={{ scaleY: 0, scaleX: 0.4, opacity: 0 }}
      animate={{ scaleY: [0, 1, 1], scaleX: [0.4, 1, 1.6], opacity: [0, 0.95, 0] }}
      transition={{ duration: rank >= 5 ? 1.6 : rank >= 4 ? 1.25 : 0.9, ease: "easeOut", times: [0, 0.3, 1] }}
      aria-hidden
    />
  );
}

/**
 * レアリティの演出（ガチャのように、何が出たかを色と格で見せる。lib/rarity.ts）。
 * 行の後ろに格の色の帯、★4 以上は帯に光が走る（格の札は RarityBadge、光の柱は RarityPillar）。
 * どれも絶対配置で、行の幅（useFitScale の測り）にも
 * 石板の高さにも効かない。押せず（pointer-events-none）、入力を止めない。
 */
function RarityFx({ rank, missed = false }: { rank: RarityRank; missed?: boolean }) {
  const look = rarityLook(rank);
  if (missed) {
    // 逃したときは格だけ灰色で残す（SR 以上を逃した悔しさを見せる）
    return rank >= 3 ? (
      <span
        className="pointer-events-none absolute left-0 top-1/2 w-7 -translate-y-1/2 text-center text-xs leading-none text-ink-3 line-through"
        aria-hidden
      >
        {look.label}
      </span>
    ) : null;
  }
  const lastStar = starDelaySec(Math.max(0, rank - 1));
  return (
    <>
      {/* 格の色の帯（左から伸びる）。行の中の文字の後ろに敷く（行は isolate） */}
      <motion.span
        className="pointer-events-none absolute inset-y-0 left-0 right-0 -z-10 origin-left rounded"
        style={{
          background: `linear-gradient(90deg, ${look.color}${rank >= 3 ? "80" : "40"}, ${look.color}26 55%, transparent)`,
        }}
        initial={{ scaleX: 0, opacity: 0 }}
        animate={{ scaleX: 1, opacity: 1 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        aria-hidden
      />
      {look.shine && (
        // 帯に光が走る（★4 で1回、★5 で2回）
        <span className="pointer-events-none absolute inset-0 overflow-hidden rounded" aria-hidden>
          <motion.span
            className="absolute inset-y-0 -left-1/3 block w-1/4 -skew-x-12 bg-white/70 blur-[2px]"
            initial={{ x: "0%" }}
            animate={{ x: "700%" }}
            transition={{
              duration: 0.6,
              ease: "easeInOut",
              delay: lastStar + 0.1,
              repeat: look.rainbow ? 1 : 0,
              repeatDelay: 0.35,
            }}
          />
        </span>
      )}
    </>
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

/** 見せる格（標本は SSR 以上に引き上げる。lib/rarity.ts） */
function findRank(f: Find): RarityRank {
  return findDisplayRank(f);
}

/**
 * 石板の縁をレア度の色で光らせる格（★4 以上の正解だけ）。それ以外は null。
 * 大当たり以上の金色の光（data-hit）があればそちらを優先する（globals.css）
 */
export function slotRarity(dig: SlotDig | undefined): 4 | 5 | null {
  if (!dig || dig.missed) return null;
  const rank = findRank(dig.find);
  return rank >= 5 ? 5 : rank >= 4 ? 4 : null;
}

/**
 * 1振りぶんの当たり表示。
 * - 初めての鉱石：「〇〇を手に入れた！ ★★」（星はレア度）を大きく出す
 * - 2個目以降：アイコンと星（レア度）と「+532」を短く出す（数は3桁区切り）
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
            <Stars count={findRarity(find)} rank={findRank(find)} />
            {find.kind === "resource" && <span className="tabular-nums">+{formatAmount(find.amount)}</span>}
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
      <Stars count={findRarity(find)} rank={findRank(find)} />
      <span className="tabular-nums text-xl text-ink-1">
        +{find.kind === "resource" ? formatAmount(find.amount) : 1}
      </span>
    </motion.div>
  );
}

/** 0 から目標の数まで、短く数え上げる（数の大きさを目で追わせる） */
function CountUp({
  value,
  from = 0,
  durationMs = 450,
  power = 3,
}: {
  value: number;
  /** 数え始める数（逆転では、止まりかけた3桁から跳ね上がる） */
  from?: number;
  durationMs?: number;
  /** 減速の強さ。大きいほど終わり際でゆっくり止まる */
  power?: number;
}) {
  const [shown, setShown] = useState(from);
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      // 終わりに向けて減速する（最後の桁がゆっくり決まる）
      setShown(Math.round(from + (value - from) * (1 - (1 - t) ** power)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, from, durationMs, power]);
  return <>{formatAmount(shown)}</>;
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
    <span className="pointer-events-none absolute left-11 top-1/2" aria-hidden>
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

/** 大当たり以上の数の拡大率（行の高さは変えずに見た目だけ大きくする）。石板の幅に収まらなければ縮める */
const HIT_SCALE: Record<"big" | "huge" | "max", number> = { big: 1.5, huge: 1.8, max: 2.1 };
/** 中当たりの数の跳ね方（ポンと跳ねて少し大きいまま止まる） */
const MID_POP = 1.4;
const MID_REST = 1.15;
/** 名前の文（「〇〇を手に入れた！」）に最低限残す幅（em）。ここまでは「…」で縮める */
const NAME_MIN_EM = 2;

/**
 * 数を拡大して見せるときの、石板からはみ出さない倍率の上限と、その数の拡大前の幅。
 * 拡大（transform）は並びの幅に効かないので、行の幅から他の要素（アイコン・札・星）と
 * 名前の最低限の幅を引いた残りに、最後の数（いちばん長い）が収まる倍率を測る。
 * それでも等倍に届かない狭い石板では、畳んでよい要素（data-optional：星）を畳む（fold）。
 * 行の高さには触らない（石板の高さを変えない）。
 */
interface Fit {
  cap: number;
  width: number;
  fold: boolean;
}

function useFitScale(
  rowRef: React.RefObject<HTMLDivElement | null>,
  numberRef: React.RefObject<HTMLSpanElement | null>,
  ghostRef: React.RefObject<HTMLSpanElement | null>,
  text: string,
): Fit | null {
  const [fit, setFit] = useState<Fit | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const row = rowRef.current;
      const number = numberRef.current;
      const ghost = ghostRef.current;
      if (!row || !number || !ghost) return;
      const style = getComputedStyle(row);
      const inner = row.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const gap = parseFloat(style.columnGap) || 0;
      let fixed = 0;
      let nameMin = 0;
      let optional = 0;
      let count = 0;
      for (const child of Array.from(row.children)) {
        if (getComputedStyle(child).position === "absolute") continue;
        count += 1;
        if (child === number) continue;
        if (child instanceof HTMLElement && child.dataset.shrink !== undefined) {
          nameMin = Math.min(child.scrollWidth, parseFloat(getComputedStyle(child).fontSize) * NAME_MIN_EM);
        } else if (child instanceof HTMLElement && child.dataset.optional !== undefined) {
          // 畳んでいても中身の幅（scrollWidth）で測る（畳む・戻すを行き来しない）
          optional += child.scrollWidth;
        } else {
          // 札は出てくるときに拡大しているので、拡大前の幅（offsetWidth）で測る。アイコン（SVG）は拡大しない
          fixed += child instanceof HTMLElement ? child.offsetWidth : child.getBoundingClientRect().width;
        }
      }
      const width = ghost.offsetWidth;
      const room = inner - fixed - nameMin - gap * Math.max(0, count - 1);
      if (width <= 0) return setFit({ cap: 1, width, fold: false });
      const fold = room - optional < width;
      setFit({ cap: Math.max(0.5, (fold ? room : room - optional) / width), width, fold });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [rowRef, numberRef, ghostRef, text]);
  return fit;
}

function tierLabel(tier: PayoutTierId): string {
  return PAYOUT_TIERS.find((t) => t.id === tier)?.label ?? "";
}

function TierCountUp({ value, tier, from = 0 }: { value: number; tier: PayoutTierId; from?: number }) {
  const { durationMs, power } = TIER_COUNT[tier];
  return <CountUp value={value} from={from} durationMs={durationMs} power={power} />;
}

/**
 * 逆転（後半昇格）の演出の時間割（採点が返ってからのミリ秒）。
 * 0〜：普通の3桁として数え上げて止まりかける → TEASE：「!?」 → REVEAL：本当の段へ跳ね上がる。
 * 石板の金色の光・告知・当たりの音もこの REVEAL まで遅らせる（先に光ると逆転にならない）。
 * 入力は止めない（押すものも待ちも無い。次の設問を打っている間に石板の中で起きる）。
 */
export const REVERSAL_TEASE_MS = 700;
export const REVERSAL_REVEAL_MS = 1200;

type ReversalPhase = "fake" | "tease" | "real";

function useReversalPhase(reversal: boolean): ReversalPhase {
  const [phase, setPhase] = useState<ReversalPhase>(reversal ? "fake" : "real");
  useEffect(() => {
    if (!reversal) return;
    const tease = window.setTimeout(() => setPhase("tease"), REVERSAL_TEASE_MS);
    const reveal = window.setTimeout(() => setPhase("real"), REVERSAL_REVEAL_MS);
    return () => {
      window.clearTimeout(tease);
      window.clearTimeout(reveal);
    };
  }, [reversal]);
  return phase;
}

/** 逆転で見せる石板か（石板の光・告知を REVERSAL_REVEAL_MS まで遅らせる） */
export function slotReversal(dig: SlotDig | undefined): boolean {
  return !!dig && !dig.missed && dig.find.kind === "resource" && dig.find.fakeAmount !== undefined;
}

/**
 * 設問の石板の中に出す、その設問で掘ったもの。
 * - 正解・初めての鉱石：「〇〇を手に入れた！ ★★」
 * - 正解・2個目以降：アイコンと名前・星（レア度）と「+532」（大きい数ほど大きく。3桁区切り）。
 *   大当たり以上は名前を省いて6桁の数に幅を回す。拡大は石板の幅に収まる倍率までで、はみ出さない
 * - 不正解・無回答：0確定。埋まっていた中身を灰色で見せて失わせる（「逃した」）
 * 入力は止めない（押すものも無い）。
 */
export function SlotFind({ dig }: { dig: SlotDig }) {
  const { find, missed } = dig;
  const amount = find.kind === "resource" ? find.amount : 1;
  const fakeAmount = find.kind === "resource" && !missed ? find.fakeAmount : undefined;
  const phase = useReversalPhase(fakeAmount !== undefined);
  const rowRef = useRef<HTMLDivElement>(null);
  const numberRef = useRef<HTMLSpanElement>(null);
  const ghostRef = useRef<HTMLSpanElement>(null);
  const revealed = phase === "real";
  // 測るのは見せる段の最後の数（数え上げの途中より短くならない）
  const finalText = `+${formatAmount(revealed || fakeAmount === undefined ? amount : fakeAmount)}`;
  const fit = useFitScale(rowRef, numberRef, ghostRef, missed ? "" : `${finalText}${phase}`);

  if (missed) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="relative mt-1.5 flex h-7 min-w-0 items-center gap-1.5 whitespace-nowrap pl-7 text-ink-3"
        aria-live="polite"
      >
        <RarityFx rank={findRank(find)} missed />
        <span className="shrink-0 tabular-nums text-base">+0</span>
        <span className="shrink-0 text-xs">逃した…</span>
        <span className="shrink-0 opacity-50">
          <OreIcon color={findColor(find)} specimen={find.kind === "specimen"} className="h-4 w-4" />
        </span>
        {/* 逃した数（最大 9,999）は狭ければ「…」で縮める。石板からはみ出さない */}
        <span
          className={`min-w-0 truncate text-xs tabular-nums ${
            // 宝石の名前は長音の「ー」が取り消し線に重なって読めなくなるので、線を引かない
            find.kind === "specimen" ? "" : "line-through"
          }`}
        >
          {findName(find)}
          {find.kind === "resource" ? ` ${formatAmount(amount)}` : ""}
        </span>
        {find.kind === "specimen" && (
          <span className="shrink-0 max-sm:hidden">
            <Stars count={findRarity(find)} />
          </span>
        )}
        {find.kind === "resource" && tierLabel(find.tier) && (
          <span className="shrink-0 text-[11px] line-through">{tierLabel(find.tier)}</span>
        )}
      </motion.div>
    );
  }

  // 配当の段で見せ方を変える。普通（3桁）は控えめにして、大当たり以上との差を大きくする。
  // 逆転は跳ね上がるまで普通の段として見せる
  const tier = find.kind === "resource" ? (revealed ? find.tier : "small") : null;
  const hit = revealed ? slotHit(dig) : null;
  // レア度（鉱石の種類で決まる。数の段とは別の軸）。逆転の前から見せてよい
  const rank = findRank(find);
  // 中当たり（1,000〜9,999）：大当たりほど派手にせず、数がポンと跳ねてかけらが少し散る
  const mid = tier === "mid";
  const style = hit ? HIT_STYLE[hit] : null;
  const numberClass = style
    ? style.number
    : tier === "mid"
      ? "text-lg text-ink-1"
      : // 普通（3桁）の数は控えめにして、レア度（色・格・星）を主役にする
        "text-xs text-ink-3";
  // 拡大は石板の幅に収まる倍率まで（6桁の数・「〇〇を手に入れた！」でもはみ出さない）
  const cap = fit?.cap ?? 1;
  const hitScale = hit ? Math.min(HIT_SCALE[hit], cap) : 1;
  const midPop = Math.min(MID_POP, cap);
  const midRest = Math.min(MID_REST, cap);
  // 等倍に届かない狭い石板では、大当たり以上の星を畳んで数に幅を回す
  const foldStars = hit !== null && fit?.fold === true;
  // 並びの幅は拡大後の大きさで取る（拡大した数の右に何も重ならない）。名前の文がそのぶん縮む
  const peak = hit ? hitScale : mid ? midPop : Math.min(1, cap);
  const reserved = fit ? fit.width * peak : undefined;
  // 数は文字の大きさではなく拡大（transform）で大きく見せる。行の高さを変えない
  // （石板が伸びて下の回答中の欄が動くのを防ぐ）
  const number =
    find.kind === "resource" ? (
      <span
        ref={numberRef}
        className={`relative inline-block shrink-0 tabular-nums leading-none ${numberClass}`}
        style={{ width: reserved }}
      >
        {/* 最後の数の幅を測るための見えない写し */}
        <span ref={ghostRef} className="invisible absolute left-0 top-0" aria-hidden>
          {finalText}
        </span>
        {revealed ? (
          <motion.span
            key="real"
            className={`inline-block origin-left ${numberClass}`}
            initial={{ scale: 1 }}
            animate={{ scale: hit ? hitScale : mid ? [1, midPop, midRest] : Math.min(1, cap) }}
            transition={{ duration: mid ? 0.45 : 0.4, ease: "easeOut", delay: hit ? 0.1 : 0 }}
          >
            +<TierCountUp value={amount} tier={find.tier} from={fakeAmount ?? 0} />
          </motion.span>
        ) : (
          // 逆転の前半：普通の3桁として数え上げて止まりかけ、「!?」で小刻みに震える
          <motion.span
            key="fake"
            className={`inline-block origin-left ${numberClass}`}
            animate={phase === "tease" ? { x: [0, -2, 2, -2, 2, 0] } : { x: 0 }}
            transition={{ duration: 0.35, ease: "easeInOut" }}
          >
            +<CountUp value={fakeAmount ?? 0} durationMs={450} power={3} />
          </motion.span>
        )}
      </span>
    ) : null;

  return (
    <motion.div
      ref={rowRef}
      initial={{ opacity: 0 }}
      animate={hit ? { opacity: 1, x: [0, -5, 5, -4, 4, -2, 0] } : { opacity: 1 }}
      transition={{ duration: hit ? 0.55 : 0.2, ease: "easeOut" }}
      className="relative isolate mt-1.5 flex h-7 min-w-0 items-center gap-1.5 whitespace-nowrap pl-1"
      aria-live="polite"
    >
      <RarityFx rank={rank} />
      <RarityBadge rank={rank} />
      {style && <Burst color={findColor(find)} count={style.burst} reach={style.reach} />}
      {mid && <Burst color={findColor(find)} count={6} reach={34} />}
      <motion.span
        className="relative shrink-0"
        initial={{ scale: 0.4 }}
        animate={{ scale: [0.4, rank >= 3 ? 1.35 : 1.1, 1] }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        style={rank >= 3 ? { filter: `drop-shadow(0 0 ${rank >= 4 ? 6 : 4}px ${rarityLook(rank).color})` } : undefined}
      >
        <OreIcon
          color={findColor(find)}
          specimen={find.kind === "specimen"}
          className={`${hit || rank >= 4 ? "h-6 w-6" : tier === "mid" || rank >= 3 ? "h-5 w-5" : "h-4 w-4"}`}
        />
        <RarityPillar rank={rank} />
      </motion.span>
      {style && (
        <motion.span
          initial={{ opacity: 0, scale: 2.4, rotate: -14 }}
          animate={{ opacity: 1, scale: 1, rotate: -6 }}
          transition={{ duration: 0.35, ease: "easeOut", delay: 0.2 }}
          className={`shrink-0 rounded px-1.5 text-xs tracking-wider ${
            hit === "max" ? "mine-rainbow-bg text-accent-ink" : "bg-positive text-accent-ink"
          }`}
        >
          {style.label}
        </motion.span>
      )}
      {phase === "tease" && (
        <motion.span
          initial={{ opacity: 0, scale: 2.2, rotate: 12 }}
          animate={{ opacity: 1, scale: 1, rotate: 4 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="shrink-0 rounded bg-accent px-1.5 text-xs tracking-wider text-accent-ink"
          aria-label="逆転"
        >
          !?
        </motion.span>
      )}
      {/* 名前の文は狭ければ「…」で縮める（数のほうを優先して石板に収める）。
          宝石は名前が主役なので縮めず、狭い画面では星と「を手に入れた」を省く（格の札で分かる） */}
      {find.kind === "specimen" ? (
        <>
          <span className="shrink-0 text-sm text-ink-1">
            {find.specimen.name}
            {find.isNew && (
              <>
                <span className="max-sm:hidden">を手に入れた</span>！
              </>
            )}
          </span>
          <span className="max-sm:hidden">
            <Stars count={findRarity(find)} rank={rank} pop />
          </span>
        </>
      ) : find.isNew ? (
        <>
          <span data-shrink className="min-w-0 truncate text-sm text-ink-1">
            {findName(find)}を手に入れた！
          </span>
          <Stars count={findRarity(find)} rank={rank} pop optional={hit !== null} folded={foldStars} />
        </>
      ) : (
        <>
          {/* 2個目以降の大当たり以上は名前を省き（アイコンの色・星・札で分かる）、6桁の数に幅を回す */}
          {!hit && (
            <span
              data-shrink
              className={`min-w-0 truncate ${rank >= 3 ? "text-sm text-ink-1" : "text-xs text-ink-2"}`}
            >
              {findName(find)}
            </span>
          )}
          <Stars count={findRarity(find)} rank={rank} pop optional={hit !== null} folded={foldStars} />
        </>
      )}
      {number}
    </motion.div>
  );
}

/**
 * 結果発表の採掘パネル。このセットで掘ったものの合計を見せる。保留が残って
 * いれば（演出中に正解が重なったぶん）ここで続きを1振りずつ掘り、1振りごとに当たり（初めてなら「〇〇を手に入れた！ ★★」、2個目以降は
 * アイコンと「+532」）が出る。中身は坑道に先に埋まっていて、振りはそれを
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
                +{formatAmount(count)}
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
 * 出題中だけ坑道の BGM を流す。自動再生の制限があるので、キー入力・タップで
 * 音を起こしてから流す（効果音もこれで鳴るようになる）。画面を離れたら止める。
 *
 * スマホのタップでは pointerdown は「ユーザー操作」に数えられず（指を離した
 * pointerup / touchend / click で数えられる）、そこで起こさないと音が出ない。
 * iOS は裏に回ると音が止まる（interrupted）ので、戻ったあとの操作でも起こし直す。
 */
const WAKE_EVENTS = ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const;

export function MineAudio() {
  useEffect(() => {
    let alive = true;
    const wake = () => {
      void unlockMineAudio().then(() => {
        if (alive) startBgm();
      });
    };
    const opts = { capture: true, passive: true } as const;
    for (const type of WAKE_EVENTS) window.addEventListener(type, wake, opts);
    wake();
    return () => {
      alive = false;
      for (const type of WAKE_EVENTS) window.removeEventListener(type, wake, opts);
      stopBgm();
    };
  }, []);
  return null;
}
