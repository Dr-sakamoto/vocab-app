"use client";

import { useState } from "react";
import PageHeader from "../../components/PageHeader";
import { motion } from "framer-motion";
import { CostLine, VillageProps, useQuizGame } from "../../contexts/QuizGameContext";
import { OreIcon } from "../../components/game/Mine";
import {
  Building,
  BuildingArt,
  BuildingKind,
  FeatureIcon,
  PickaxeArt,
} from "../../components/village/VillageArt";
import { FacilityId } from "@/lib/mining";
import { REFINERY_FLOOR_STEP } from "@/lib/mineEconomy";

/**
 * 地上の集落（`/village`）。掘った資源鉱石を払って、ツルハシを強くし、施設を建てる
 * （lib/mineEconomy.ts）。文字で説明せず、絵で見せる：
 * - 地上の景色に建物が並び、建っていれば色付き、まだなら足場と影（建てられれば影が脈打つ）
 * - 建物を押すと、要る鉱石がアイコンと貯まり具合のバーで出る
 * - ツルハシは4段を絵で並べ、それぞれの下に掘れるようになる鉱石を置く
 * 出題の流れには属さない独立ページなので、ここへの行き来は出題中の割り込みにはならない。
 */
export default function VillagePage() {
  const { village } = useQuizGame();
  // 押すまでは、いま建てられる建物を開いておく（在庫の復元を待ってから決まる）
  const [picked, setSelected] = useState<BuildingKind | null>(null);
  const selected = picked ?? firstToBuild(village);

  return (
    <div className="rock-backdrop min-h-dvh p-3">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 py-3">
        <PageHeader title="集落">
          <Stock resources={village.resources} />
        </PageHeader>

        <Scene village={village} selected={selected} onSelect={setSelected} />
        <BuildingDetail village={village} kind={selected} />
        <PickaxeRow village={village} />
      </div>
    </div>
  );
}

/** 最初に開いておく建物：建てられるもの → まだのもの → 増産所 */
function firstToBuild(village: VillageProps): BuildingKind {
  const ready = village.facilities.find((f) => !f.built && f.affordable);
  if (ready) return ready.id;
  const pending = village.facilities.find((f) => !f.built);
  return pending ? pending.id : "refinery";
}

/** 在庫（アイコンと数だけ） */
function Stock({ resources }: { resources: VillageProps["resources"] }) {
  return (
    <div className="ml-auto flex flex-wrap justify-end gap-x-2.5 gap-y-1 text-[11px] tabular-nums text-ink-2">
      {resources.map((r) => (
        <span key={r.id} className="flex items-center gap-0.5" title={r.name}>
          <OreIcon color={r.color} className="h-3.5 w-3.5" />
          {compact(r.count)}
        </span>
      ))}
    </div>
  );
}

function compact(n: number): string {
  return n >= 10000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : n.toLocaleString();
}

interface Spot {
  kind: BuildingKind;
  name: string;
  built: boolean;
  affordable: boolean;
  /** 費用の貯まり具合（0〜1）。建設済み・上限なら 1 */
  progress: number;
  level: number;
}

function costProgress(lines: CostLine[] | null): number {
  if (!lines || lines.length === 0) return 1;
  const need = lines.reduce((s, l) => s + l.need, 0);
  const have = lines.reduce((s, l) => s + Math.min(l.have, l.need), 0);
  return have / need;
}

function spotsOf(village: VillageProps): Spot[] {
  return [
    ...village.facilities.map((f) => ({
      kind: f.id,
      name: f.name,
      built: f.built,
      affordable: f.affordable,
      progress: f.built ? 1 : costProgress(f.cost),
      level: 0,
    })),
    {
      kind: "refinery" as const,
      name: "増産所",
      built: village.refinery.level > 0,
      affordable: village.refinery.affordable,
      progress: costProgress(village.refinery.cost),
      level: village.refinery.level,
    },
  ];
}

/** 集落の地面（アイソメ）。横5×縦4のマスで、縦の手前2列（5×2＝10マス）がドリルの枠 */
const GRID = { cols: 5, rows: 4, a: 40, b: 20, ox: 170, oy: 56, thick: 14, w: 380, h: 262 };
/** 建物の絵の倍率（接地点が (32, 48) の 64×60 の絵を、マスの中心へ置く） */
const ART_SCALE = 1.1;
/** 奥の列に建物が並び、手前の2列がドリルの枠。間の1列は道 */
const FACILITY_TILES: Record<BuildingKind, [number, number]> = {
  survey: [0, 0],
  dressing: [1, 0],
  prospect: [2, 0],
  refinery: [3, 0],
};
/** 飾りの木（建物もドリルの枠も道も無い空きマス） */
const TREE_TILES: [number, number][] = [
  [4, 0],
  [0, 1],
  [4, 1],
];
const PATH_ROW = 1;

/** マス (i, j) の中心 */
function tileCenter(i: number, j: number): [number, number] {
  const { a, b, ox, oy } = GRID;
  return [ox + (i - j) * a, oy + (i + j + 1) * b];
}

/** マス (i, j) のひし形の頂点（上・右・下・左） */
function tilePoints(i: number, j: number): string {
  const [cx, cy] = tileCenter(i, j);
  const { a, b } = GRID;
  return `${cx},${cy - b} ${cx + a},${cy} ${cx},${cy + b} ${cx - a},${cy}`;
}

/** 飾りの木 */
function Tree({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g stroke="var(--mine-outline)" strokeWidth="1" strokeLinejoin="round">
      <ellipse cx={cx} cy={cy + 2} rx="13" ry="5" fill="#000" opacity="0.12" stroke="none" />
      <rect x={cx - 2.5} y={cy - 8} width="5" height="10" fill="#8a5b3b" />
      <circle cx={cx} cy={cy - 17} r="11" fill="#2f8f3f" />
      <circle cx={cx - 5} cy={cy - 12} r="8" fill="#3aa84c" />
      <circle cx={cx + 6} cy={cy - 13} r="7" fill="#2f8f3f" />
    </g>
  );
}

/** ドリルの枠（まだ使えない区画）：土の区画に、鍵 */
function DrillPlot({ i, j }: { i: number; j: number }) {
  const [cx, cy] = tileCenter(i, j);
  return (
    <g aria-hidden>
      <polygon
        points={tilePoints(i, j)}
        fill="var(--mine-dirt)"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1"
        strokeDasharray="4 3"
      />
      <g fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1.6" strokeLinecap="round">
        <path d={`M${cx - 3.2} ${cy - 1}v-2.4a3.2 3.2 0 0 1 6.4 0V${cy - 1}`} />
        <rect x={cx - 5} y={cy - 1} width="10" height="7.5" rx="1.6" fill="rgba(255,255,255,0.35)" />
      </g>
    </g>
  );
}

/**
 * 地上の景色。斜め上から見た地面（アイソメ）に建物が4つ建ち、手前にドリルの枠が2×5並ぶ。
 * 建物を押すと下に詳しく出る。建てられる建物には上に「！」が跳ねる。
 * ドリルの枠はまだ使えない（絵だけ）ので、押せない。
 */
function Scene({
  village,
  selected,
  onSelect,
}: {
  village: VillageProps;
  selected: BuildingKind;
  onSelect: (kind: BuildingKind) => void;
}) {
  const { cols, rows, a, b, ox, oy, thick, w, h } = GRID;
  const spots = spotsOf(village);
  const left: [number, number] = [ox - rows * a, oy + rows * b];
  const right: [number, number] = [ox + cols * a, oy + cols * b];
  const bottom: [number, number] = [ox + (cols - rows) * a, oy + (cols + rows) * b];
  const top: [number, number] = [ox, oy];

  // 奥から手前へ描く（手前の建物が奥の建物を隠す）
  const items = [
    ...spots.map((spot) => ({ type: "building" as const, spot, pos: FACILITY_TILES[spot.kind] })),
    ...TREE_TILES.map((pos) => ({ type: "tree" as const, pos })),
  ].sort((p, q) => p.pos[0] + p.pos[1] - (q.pos[0] + q.pos[1]) || p.pos[0] - q.pos[0]);

  return (
    <div className="mine-surface relative overflow-hidden rounded-lg" style={{ aspectRatio: `${w} / ${h}` }}>
      {/* 雲 */}
      <span
        className="absolute left-[8%] top-3 h-4 w-14 rounded-full"
        style={{ backgroundColor: "var(--mine-cloud)" }}
      />
      <span
        className="absolute left-[72%] top-6 h-3 w-10 rounded-full"
        style={{ backgroundColor: "var(--mine-cloud)" }}
      />
      <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 h-full w-full" aria-hidden>
        {/* 地面の厚み（土） */}
        <polygon
          points={`${left} ${bottom} ${bottom[0]},${bottom[1] + thick} ${left[0]},${left[1] + thick}`}
          fill="var(--mine-dirt)"
          stroke="var(--mine-outline)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <polygon
          points={`${bottom} ${right} ${right[0]},${right[1] + thick} ${bottom[0]},${bottom[1] + thick}`}
          fill="var(--mine-dirt)"
          stroke="var(--mine-outline)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <polygon
          points={`${left} ${bottom} ${bottom[0]},${bottom[1] + thick} ${left[0]},${left[1] + thick}`}
          fill="rgba(0,0,0,0.18)"
        />
        <polygon
          points={`${bottom} ${right} ${right[0]},${right[1] + thick} ${bottom[0]},${bottom[1] + thick}`}
          fill="rgba(0,0,0,0.3)"
        />
        {/* 草地 */}
        <polygon
          points={`${top} ${right} ${bottom} ${left}`}
          fill="var(--mine-grass)"
          stroke="var(--mine-outline)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {Array.from({ length: cols * rows }, (_, n) => {
          const i = n % cols;
          const j = Math.floor(n / cols);
          if (j >= 2) return <DrillPlot key={n} i={i} j={j} />;
          if (j === PATH_ROW && i >= 1 && i <= 3) {
            return <polygon key={n} points={tilePoints(i, j)} fill="#e6cf9a" opacity="0.55" />;
          }
          return (i + j) % 2 === 0 ? (
            <polygon key={n} points={tilePoints(i, j)} fill="#fff" opacity="0.07" />
          ) : null;
        })}
        {/* 選んでいる建物のマス */}
        {spots.map((spot) =>
          spot.kind === selected ? (
            <polygon
              key={spot.kind}
              points={tilePoints(...FACILITY_TILES[spot.kind])}
              fill="var(--accent)"
              fillOpacity="0.2"
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          ) : null,
        )}
        {items.map((item) => {
          const [cx, cy] = tileCenter(...item.pos);
          if (item.type === "tree") return <Tree key={`tree-${item.pos}`} cx={cx} cy={cy} />;
          const { spot } = item;
          const ratio = spot.built && spot.kind !== "refinery" ? 1 : spot.progress;
          return (
            <g key={spot.kind}>
              <g transform={`translate(${cx - 32 * ART_SCALE} ${cy - 48 * ART_SCALE}) scale(${ART_SCALE})`}>
                <BuildingArt
                  kind={spot.kind}
                  built={spot.built}
                  affordable={spot.affordable}
                  level={spot.level}
                />
              </g>
              {/* 建つまでの貯まり具合 */}
              <rect x={cx - 16} y={cy - 58} width="32" height="4.5" rx="2.2" fill="var(--surface-1)" opacity="0.9" />
              <rect
                x={cx - 16}
                y={cy - 58}
                width={32 * ratio}
                height="4.5"
                rx="2.2"
                fill={spot.built ? "var(--positive)" : "var(--accent)"}
              />
              {spot.kind === "refinery" && spot.level > 0 && (
                <g>
                  <rect x={cx + 19} y={cy - 62} width="26" height="12" rx="3" fill="var(--surface-1)" opacity="0.92" />
                  <text
                    x={cx + 32}
                    y={cy - 53}
                    textAnchor="middle"
                    fontSize="9"
                    fill="var(--ink-2)"
                    style={{ fontVariantNumeric: "tabular-nums" }}
                  >
                    Lv{spot.level}
                  </text>
                </g>
              )}
              {!spot.built && spot.affordable && (
                <motion.g
                  animate={{ y: [0, -4, 0] }}
                  transition={{ duration: 0.9, repeat: Infinity }}
                  aria-hidden
                >
                  <circle cx={cx} cy={cy - 71} r="7.5" fill="var(--accent)" />
                  <text x={cx} y={cy - 67.6} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--accent-ink)">
                    !
                  </text>
                </motion.g>
              )}
            </g>
          );
        })}
      </svg>
      {/* 押せる範囲（建物ごと）。見た目は上の絵 */}
      {spots.map((spot) => {
        const [cx, cy] = tileCenter(...FACILITY_TILES[spot.kind]);
        const active = spot.kind === selected;
        return (
          <button
            key={spot.kind}
            type="button"
            onClick={() => onSelect(spot.kind)}
            aria-pressed={active}
            aria-label={`${spot.name}${spot.built ? "（建設済み）" : ""}`}
            className="absolute rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            style={{
              left: `${((cx - 32) / w) * 100}%`,
              top: `${((cy - 58) / h) * 100}%`,
              width: `${(64 / w) * 100}%`,
              height: `${(80 / h) * 100}%`,
              clipPath: "polygon(50% 0, 88% 34%, 88% 82%, 50% 100%, 12% 82%, 12% 34%)",
            }}
          />
        );
      })}
    </div>
  );
}

/** 要る鉱石：アイコンと、持っている分だけ伸びるバー */
function CostBars({ lines }: { lines: CostLine[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      {lines.map((line) => {
        const ratio = Math.min(1, line.have / line.need);
        const enough = ratio >= 1;
        return (
          <div key={line.id} className="flex items-center gap-2" title={line.name}>
            <OreIcon color={line.color} className="h-5 w-5" />
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-line">
              <motion.div
                className={`h-full rounded-full ${enough ? "bg-positive" : "bg-accent"}`}
                initial={false}
                animate={{ width: `${ratio * 100}%` }}
                transition={{ duration: 0.4, ease: "easeOut" }}
              />
            </div>
            <span
              className={`w-24 shrink-0 text-right text-[11px] tabular-nums ${
                enough ? "text-positive" : "text-ink-3"
              }`}
            >
              {enough ? "✓" : `${compact(line.have)} / ${compact(line.need)}`}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function BuildButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="min-h-9 w-full rounded-md bg-accent px-3 py-2 text-sm text-accent-ink transition disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-3"
    >
      {label}
    </button>
  );
}

/** 押した建物の中身：何が開くか（アイコン）、要る鉱石（バー）、建てるボタン */
function BuildingDetail({ village, kind }: { village: VillageProps; kind: BuildingKind }) {
  const facility = village.facilities.find((f) => f.id === kind);
  const isRefinery = kind === "refinery";
  const built = isRefinery ? false : facility?.built === true;
  const cost = isRefinery ? village.refinery.cost : (facility?.cost ?? []);
  const affordable = isRefinery ? village.refinery.affordable : facility?.affordable === true;
  const name = isRefinery ? "増産所" : (facility?.name ?? "");

  return (
    <motion.div
      key={kind}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="stone-panel flex gap-3 p-3"
    >
      <Building
        kind={kind}
        built={isRefinery ? village.refinery.level > 0 : built}
        level={village.refinery.level}
        className="h-20 w-20 shrink-0"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm text-ink-1">{name}</span>
          <span className="flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-ink-2">
            <FeatureIcon kind={kind} className="h-3.5 w-3.5" />
            {isRefinery ? (
              <span className="tabular-nums">
                1振りの最低 {village.refinery.amountFloor}
                {cost && <> → {village.refinery.amountFloor + REFINERY_FLOOR_STEP}</>}
              </span>
            ) : (
              facility?.feature
            )}
          </span>
        </div>
        {built ? (
          <span className="flex items-center gap-1 text-xs text-positive">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden>
              <path d="M5 12l5 5 9-10" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            建設済み
          </span>
        ) : cost ? (
          <>
            <CostBars lines={cost} />
            <BuildButton
              label={isRefinery && village.refinery.level > 0 ? "強化する" : "建てる"}
              disabled={!village.ready || !affordable}
              onClick={() => (isRefinery ? village.onUpgradeRefinery() : village.onBuild(kind as FacilityId))}
            />
          </>
        ) : (
          <span className="text-xs text-ink-3">最大まで強化した</span>
        )}
      </div>
    </motion.div>
  );
}

/**
 * ツルハシ4段を絵で並べる。持っている段までは色付き、次の段は貯まり具合のリング、
 * その先は影。各段の下に、その段で掘れるようになる鉱石を置く。
 */
function PickaxeRow({ village }: { village: VillageProps }) {
  const { pickaxe } = village;
  const next = pickaxe.next;
  return (
    <div className="stone-panel p-3">
      <div className="grid grid-cols-4 items-end gap-1">
        {pickaxe.all.map((p, level) => {
          const owned = level <= pickaxe.level;
          const isNext = level === pickaxe.level + 1;
          const isCurrent = level === pickaxe.level;
          return (
            <div key={p.name} className="flex flex-col items-center gap-1" title={p.name}>
              <div
                className={`relative flex h-16 w-16 items-center justify-center rounded-full ${
                  isCurrent ? "bg-surface-2 ring-2 ring-accent" : ""
                }`}
              >
                {isNext && next && <ProgressRing progress={next.progress} />}
                <span className={owned ? "" : "opacity-30 grayscale"}>
                  <PickaxeArt level={level} className="h-11 w-11" />
                </span>
              </div>
              <div className="flex items-center gap-0.5">
                {p.ores.map((ore) => (
                  <span key={ore.id} className={owned ? "" : "opacity-40"}>
                    <OreIcon color={ore.color} className="h-4 w-4" />
                  </span>
                ))}
                {!owned && (
                  <svg viewBox="0 0 24 24" className="h-3 w-3 text-ink-3" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
                    <rect x="5" y="11" width="14" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                  </svg>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {next && (
        <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
          <CostBars lines={next.cost} />
          <BuildButton
            label={`${next.name}を作る`}
            disabled={!village.ready || !next.affordable}
            onClick={village.onUpgradePickaxe}
          />
        </div>
      )}
    </div>
  );
}

/** 次のツルハシの貯まり具合を、絵のまわりのリングで見せる */
function ProgressRing({ progress }: { progress: number }) {
  const r = 29;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 64 64" className="absolute inset-0 h-16 w-16 -rotate-90" aria-hidden>
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--line)" strokeWidth="4" />
      <motion.circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={c}
        initial={false}
        animate={{ strokeDashoffset: c * (1 - progress) }}
        transition={{ duration: 0.5 }}
      />
    </svg>
  );
}
