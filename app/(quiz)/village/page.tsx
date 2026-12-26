"use client";

import { useEffect, useState } from "react";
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
import {
  DRILL_KINDS,
  DRILL_LEVEL_MAX,
  DRILL_MAX_HOURS,
  DRILL_STEPS,
  DRILL_YIELD_BY_KIND,
} from "@/lib/drills";
import type { DrillKind } from "@/lib/drills";
import { formatCompact } from "@/lib/amountFormat";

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
  // ドリルの枠を押しているとき（建物の選択とは排他）
  const [slot, setSlot] = useState<number | null>(null);
  const now = useNow();

  if (!village.enabled) {
    return (
      <div className="rock-backdrop min-h-dvh p-3">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 py-3">
          <PageHeader title="集落" />
          <div className="stone-panel p-4 text-xs text-ink-3">
            施設・経済は一時停止中。持ち物と建てた施設はそのまま残っていて、設定でオンに戻すと続きから動く。
          </div>
        </div>
      </div>
    );
  }

  if (!village.enabled) {
    return (
      <div className="rock-backdrop min-h-dvh p-3">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 py-3">
          <PageHeader title="集落" />
          <div className="stone-panel p-4 text-xs text-ink-3">
            施設・経済は一時停止中。持ち物と建てた施設はそのまま残っていて、設定でオンに戻すと続きから動く。
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rock-backdrop min-h-dvh p-3">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 py-3">
        <PageHeader title="集落">
          <Stock resources={village.resources} />
        </PageHeader>

        <Scene
          village={village}
          selected={slot === null ? selected : null}
          selectedSlot={slot}
          onSelect={(kind) => {
            setSlot(null);
            setSelected(kind);
          }}
          onSelectSlot={setSlot}
        />
        {slot === null ? (
          <BuildingDetail village={village} kind={selected} />
        ) : (
          <DrillDetail key={slot} village={village} slot={slot} />
        )}
        {village.drills.slots > 0 && <DrillSummary village={village} now={now} />}
        <PickaxeRow village={village} />
      </div>
    </div>
  );
}

/** 30秒ごとに進む現在時刻（ドリルのたまり具合の表示用）。復元前は 0 */
function useNow(): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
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

/** 在庫・費用・回収は大きな数になるので短く出す（9,999 / 12.3k / 1.2M。切り捨て） */
const compact = formatCompact;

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
const GRID = { cols: 5, rows: 4, a: 40, b: 20, ox: 170, oy: 56, w: 380, h: 262 };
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
/**
 * 家並みのマス。集落の地面の外側の、空いている野原（左奥・手前の左右）に交互に建っていく
 * （lib/villageGrowth.ts の houseCount の数だけ）。奥の右側は施設の真後ろで隠れるので使わない
 */
const HOUSE_TILES: [number, number][] = [
  [-1, 1],
  [-1, 2],
  [5, 1],
  [1, 4],
  [5, 2],
  [2, 4],
  [-1, 0],
];
/** 家の色（壁・屋根）。家ごとに順に使う */
const HOUSE_COLORS: [string, string][] = [
  ["#e8d9b5", "#b5523b"],
  ["#d7b48a", "#4f6d8f"],
  ["#e3e0d8", "#7a5a3a"],
  ["#cdb08a", "#3f7f5a"],
  ["#e8d9b5", "#8a4f7a"],
  ["#d9c7a6", "#b5523b"],
  ["#e3e0d8", "#4f6d8f"],
];

/** ドリルの枠は手前2列×5（枠 0〜9 を左上から右へ、奥の列→手前の列の順） */
const DRILL_SLOTS_VIEW = 10;
function slotOf(i: number, j: number): number {
  return (j - 2) * GRID.cols + i;
}
function tileOfSlot(slot: number): [number, number] {
  return [slot % GRID.cols, 2 + Math.floor(slot / GRID.cols)];
}
function depthOfSlot(slot: number): number {
  const [i, j] = tileOfSlot(slot);
  return i + j;
}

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

/**
 * 集落の家（アイソメの小さな箱と寄棟の屋根）。窓は時間帯で灯る（夕方・晩。globals.css の .village-window）
 */
function House({ cx, cy, n }: { cx: number; cy: number; n: number }) {
  const [wall, roof] = HOUSE_COLORS[n % HOUSE_COLORS.length];
  const hw = 15;
  const hh = 7.5;
  const H = 13;
  const top = cy - H;
  return (
    <g stroke="var(--mine-outline)" strokeWidth="1" strokeLinejoin="round" aria-hidden>
      <ellipse cx={cx} cy={cy + 2} rx="18" ry="6" fill="#000" opacity="0.14" stroke="none" />
      {/* 左の壁・右の壁 */}
      <polygon points={`${cx - hw},${cy} ${cx},${cy + hh} ${cx},${top + hh} ${cx - hw},${top}`} fill={wall} />
      <polygon points={`${cx + hw},${cy} ${cx},${cy + hh} ${cx},${top + hh} ${cx + hw},${top}`} fill={wall} />
      <polygon points={`${cx + hw},${cy} ${cx},${cy + hh} ${cx},${top + hh} ${cx + hw},${top}`} fill="#000" opacity="0.14" stroke="none" />
      {/* 窓（左の壁）と戸口（右の壁） */}
      <polygon
        className="village-window"
        points={`${cx - 10},${top + 4} ${cx - 5},${top + 6.5} ${cx - 5},${top + 11.5} ${cx - 10},${top + 9}`}
      />
      <polygon points={`${cx + 4},${top + 9.5} ${cx + 8},${top + 7.5} ${cx + 8},${cy + 3.5} ${cx + 4},${cy + 5.5}`} fill="#6b4a33" />
      {/* 屋根（寄棟。見える2面） */}
      <polygon points={`${cx - hw - 2},${top} ${cx},${top + hh + 1} ${cx},${top - 13}`} fill={roof} />
      <polygon points={`${cx + hw + 2},${top} ${cx},${top + hh + 1} ${cx},${top - 13}`} fill={roof} />
      <polygon points={`${cx + hw + 2},${top} ${cx},${top + hh + 1} ${cx},${top - 13}`} fill="#000" opacity="0.18" stroke="none" />
    </g>
  );
}

/** 次に家が建つ場所の目印（杭と縄）。工業を進めると、ここに家が建つ */
function HousePlot({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g aria-hidden opacity="0.55">
      <polygon
        points={`${cx},${cy - 8} ${cx + 16},${cy} ${cx},${cy + 8} ${cx - 16},${cy}`}
        fill="none"
        stroke="#fff"
        strokeWidth="1"
        strokeDasharray="3 2.5"
      />
      {[
        [cx, cy - 8],
        [cx + 16, cy],
        [cx, cy + 8],
        [cx - 16, cy],
      ].map(([x, y]) => (
        <rect key={`${x},${y}`} x={x - 1} y={y - 5} width="2" height="5" fill="#8a5b3b" />
      ))}
    </g>
  );
}

/** ドリルの枠の地面：土の区画。まだ開いていなければ鍵（次に買える枠は金色で脈打つ） */
function DrillPlot({ i, j, open, next }: { i: number; j: number; open: boolean; next: boolean }) {
  const [cx, cy] = tileCenter(i, j);
  return (
    <g aria-hidden>
      <polygon
        points={tilePoints(i, j)}
        fill="var(--mine-dirt)"
        stroke={next ? "var(--accent)" : "rgba(255,255,255,0.28)"}
        strokeWidth={next ? 1.6 : 1}
        strokeDasharray={open ? undefined : "4 3"}
      />
      {!open && (
        <g
          fill="none"
          stroke={next ? "#fff" : "rgba(255,255,255,0.6)"}
          strokeWidth="1.6"
          strokeLinecap="round"
        >
          <path d={`M${cx - 3.2} ${cy - 1}v-2.4a3.2 3.2 0 0 1 6.4 0V${cy - 1}`} />
          <rect x={cx - 5} y={cy - 1} width="10" height="7.5" rx="1.6" fill="rgba(255,255,255,0.35)" />
        </g>
      )}
    </g>
  );
}

/** 建てたドリル：やぐらと、地面へ刺さるドリル。Lvはバッジで、掘る鉱石は台座の鉱石の色で見せる */
function DrillRig({
  cx,
  cy,
  level,
  running,
  oreColor,
}: {
  cx: number;
  cy: number;
  level: number;
  running: boolean;
  oreColor: string;
}) {
  return (
    <g stroke="var(--mine-outline)" strokeWidth="1" strokeLinejoin="round" aria-hidden>
      <ellipse cx={cx} cy={cy + 3} rx="15" ry="6" fill="#000" opacity="0.18" stroke="none" />
      <polygon points={`${cx - 11},${cy + 2} ${cx},${cy + 8} ${cx + 11},${cy + 2} ${cx},${cy - 4}`} fill="#9aa3ad" />
      <polygon points={`${cx - 11},${cy + 2} ${cx},${cy + 8} ${cx},${cy + 13} ${cx - 11},${cy + 7}`} fill="#6f7882" />
      <polygon points={`${cx + 11},${cy + 2} ${cx},${cy + 8} ${cx},${cy + 13} ${cx + 11},${cy + 7}`} fill="#58616b" />
      <polygon points={`${cx - 5},${cy} ${cx},${cy - 22} ${cx + 5},${cy}`} fill="#d9a441" />
      {/* 掘っている鉱石（台座の手前に積んだ塊） */}
      <polygon
        points={`${cx - 12},${cy + 9} ${cx - 9},${cy + 4} ${cx - 4},${cy + 5} ${cx - 3},${cy + 10} ${cx - 8},${cy + 12}`}
        fill={oreColor}
      />
      <motion.g
        animate={running ? { x: [0, 1.2, 0, -1.2, 0] } : { x: 0 }}
        transition={{ duration: 0.35, repeat: Infinity }}
      >
        <polygon points={`${cx - 3},${cy - 22} ${cx + 3},${cy - 22} ${cx},${cy - 29}`} fill="#cfd6dd" />
      </motion.g>
      {/* 動いている間は、やぐらの上から煙が上がる */}
      {running &&
        [0, 1].map((k) => (
          <motion.circle
            key={k}
            r="2.6"
            fill="var(--mine-cloud)"
            stroke="none"
            initial={{ cx: cx - 2, cy: cy - 30, opacity: 0.75 }}
            animate={{ cx: [cx - 2, cx - 9], cy: [cy - 30, cy - 44], opacity: [0.75, 0] }}
            transition={{ duration: 2, repeat: Infinity, delay: k * 1 }}
          />
        ))}
      <rect x={cx + 6} y={cy - 22} width="20" height="11" rx="3" fill="var(--surface-1)" opacity="0.92" stroke="none" />
      <text x={cx + 16} y={cy - 13.5} textAnchor="middle" fontSize="8.5" fill="var(--ink-2)" stroke="none" style={{ fontVariantNumeric: "tabular-nums" }}>
        Lv{level}
      </text>
    </g>
  );
}

/**
 * 地上の景色。斜め上から見た地面（アイソメ）に建物が4つ建ち、手前にドリルの枠が2×5並ぶ。
 * 建物を押すと下に詳しく出る。建てられる建物には上に「！」が跳ねる。
 * ドリルの枠は土地を買うと開き、押すと下に詳しく出る。
 */
function Scene({
  village,
  selected,
  selectedSlot,
  onSelect,
  onSelectSlot,
}: {
  village: VillageProps;
  selected: BuildingKind | null;
  selectedSlot: number | null;
  onSelect: (kind: BuildingKind) => void;
  onSelectSlot: (slot: number) => void;
}) {
  const { cols, rows, a, b, ox, oy, w, h } = GRID;
  const spots = spotsOf(village);
  const left: [number, number] = [ox - rows * a, oy + rows * b];
  const right: [number, number] = [ox + cols * a, oy + cols * b];
  const bottom: [number, number] = [ox + (cols - rows) * a, oy + (cols + rows) * b];
  const top: [number, number] = [ox, oy];

  // 奥から手前へ描く（手前の建物が奥の建物を隠す）
  const houses = Math.min(village.houses, HOUSE_TILES.length);
  const items = [
    ...spots.map((spot) => ({ type: "building" as const, spot, pos: FACILITY_TILES[spot.kind] })),
    ...TREE_TILES.map((pos) => ({ type: "tree" as const, pos })),
    ...HOUSE_TILES.slice(0, houses).map((pos, n) => ({ type: "house" as const, pos, n })),
  ].sort((p, q) => p.pos[0] + p.pos[1] - (q.pos[0] + q.pos[1]) || p.pos[0] - q.pos[0]);

  return (
    <div className="relative overflow-hidden rounded-lg" style={{ aspectRatio: `${w} / ${h}`, backgroundColor: "var(--mine-grass)" }}>
      <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 h-full w-full" aria-hidden>
        {/* 地面：全面が野原（空は見せない）。区画の輪郭は描かず、同じ地面の上に建物が立つ絵にする */}
        <polygon points={`${top} ${right} ${bottom} ${left}`} fill="#fff" opacity="0.06" />
        {Array.from({ length: cols * rows }, (_, n) => {
          const i = n % cols;
          const j = Math.floor(n / cols);
          if (j >= 2) {
            const slot = slotOf(i, j);
            return <DrillPlot key={n} i={i} j={j} open={slot < village.drills.slots} next={slot === village.drills.slots} />;
          }
          if (j === PATH_ROW && i >= 1 && i <= 3) {
            return <polygon key={n} points={tilePoints(i, j)} fill="#e6cf9a" opacity="0.55" />;
          }
          return (i + j) % 2 === 0 ? (
            <polygon key={n} points={tilePoints(i, j)} fill="#fff" opacity="0.07" />
          ) : null;
        })}
        {/* 次に家が建つ場所 */}
        {houses < HOUSE_TILES.length && <HousePlot cx={tileCenter(...HOUSE_TILES[houses])[0]} cy={tileCenter(...HOUSE_TILES[houses])[1]} />}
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
        {/* 選んでいるドリルの枠 */}
        {selectedSlot !== null && (
          <polygon
            points={tilePoints(...tileOfSlot(selectedSlot))}
            fill="var(--accent)"
            fillOpacity="0.2"
            stroke="var(--accent)"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        )}
        {/* 建てたドリル（奥から手前へ） */}
        {Array.from({ length: DRILL_SLOTS_VIEW }, (_, slot) => slot)
          .filter((slot) => village.drills.levels[slot] > 0)
          .sort((p, q) => depthOfSlot(p) - depthOfSlot(q))
          .map((slot) => {
            const [cx, cy] = tileCenter(...tileOfSlot(slot));
            return (
              <DrillRig
                key={slot}
                cx={cx}
                cy={cy}
                level={village.drills.levels[slot]}
                running={village.drills.coal > 0}
                oreColor={oreOf(village, village.drills.kinds[slot]).color}
              />
            );
          })}
        {items.map((item) => {
          const [cx, cy] = tileCenter(...item.pos);
          if (item.type === "tree") return <Tree key={`tree-${item.pos}`} cx={cx} cy={cy} />;
          if (item.type === "house") return <House key={`house-${item.pos}`} cx={cx} cy={cy} n={item.n} />;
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
      {/* 押せる範囲（ドリルの枠ごと）。開いている枠と、次に買える枠だけ押せる */}
      {Array.from({ length: DRILL_SLOTS_VIEW }, (_, slot) => slot).map((slot) => {
        if (slot > village.drills.slots) return null;
        const [cx, cy] = tileCenter(...tileOfSlot(slot));
        const level = village.drills.levels[slot];
        return (
          <button
            key={`slot-${slot}`}
            type="button"
            onClick={() => onSelectSlot(slot)}
            aria-pressed={slot === selectedSlot}
            aria-label={
              slot < village.drills.slots
                ? level > 0
                  ? `${drillName(village, village.drills.kinds[slot])}（Lv${level}）`
                  : `ドリル${slot + 1}（空き）`
                : `ドリルの枠${slot + 1}（未開放）`
            }
            className="absolute focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            style={{
              left: `${((cx - GRID.a) / w) * 100}%`,
              top: `${((cy - GRID.b - 14) / h) * 100}%`,
              width: `${((GRID.a * 2) / w) * 100}%`,
              height: `${((GRID.b * 2 + 14) / h) * 100}%`,
              clipPath: "polygon(50% 0, 100% 60%, 50% 100%, 0 60%)",
            }}
          />
        );
      })}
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

/** 要る定着語数の貯まり具合（鉱石のバーと同じ並び） */
function RetainedBar({ have, need }: { have: number; need: number }) {
  const enough = have >= need;
  return (
    <div className="flex items-center gap-2 text-[11px] tabular-nums text-ink-3">
      <span>定着語</span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-line">
        <div
          className={`h-full rounded-full ${enough ? "bg-positive" : "bg-accent"}`}
          style={{ width: `${Math.min(100, (have / need) * 100)}%` }}
        />
      </div>
      <span className={`w-24 shrink-0 text-right ${enough ? "text-positive" : ""}`}>
        {enough ? "✓" : `${have} / ${need}`}
      </span>
    </div>
  );
}

/**
 * 増産所の効き目。正解1問で掘れる数の平均を、いま → 強化後 で見せる
 * （以前の「1振りの最低」は、手に入る数がどれだけ増えるのか分からなかった）
 */
function RefineryEffect({ refinery }: { refinery: VillageProps["refinery"] }) {
  const { average, averageNext, averageBase, cost, level, levelMax } = refinery;
  const gain = (n: number) => `+${Math.round((n / averageBase - 1) * 100)}%`;
  return (
    <div className="flex flex-col gap-1 text-xs text-ink-2">
      <div className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
        <span>正解1問の平均</span>
        <span className="text-ink-1">
          {average.toLocaleString("ja-JP")}個{level > 0 && `（${gain(average)}）`}
        </span>
        {cost && (
          <span className="text-positive">
            → {averageNext.toLocaleString("ja-JP")}個（{gain(averageNext)}）
          </span>
        )}
      </div>
      <span className="text-[11px] text-ink-3">
        Lv {level} / {levelMax}・大当たりや宝石の出やすさは変わらない
      </span>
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
            {isRefinery ? "掘れる数が増える" : facility?.feature}
          </span>
        </div>
        {isRefinery && <RefineryEffect refinery={village.refinery} />}
        {built ? (
          <span className="flex items-center gap-1 text-xs text-positive">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden>
              <path d="M5 12l5 5 9-10" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            建設済み
          </span>
        ) : cost ? (
          <>
            {facility && <RetainedBar have={village.retained} need={facility.retainedNeeded} />}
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

/** 在庫の並びから鉱石の名前と色を引く */
function oreOf(village: VillageProps, id: string): { name: string; color: string } {
  const ore = village.resources.find((r) => r.id === id);
  return { name: ore?.name ?? id, color: ore?.color ?? "#888" };
}

/** 鉄ドリル・銅ドリル… の名前 */
function drillName(village: VillageProps, kind: string): string {
  return `${oreOf(village, kind).name.replace("鉱石", "")}ドリル`;
}

/**
 * 空いた枠にどのドリルを置くかを選ぶ。4種類を並べ、それぞれの1回ぶん（Lv1・上限までためたとき）の産出を添える。
 * 安い鉱石のドリルほど多く出て、価値の合計はどれも同じ。置いたら替わらない
 */
function DrillKindPicker({
  village,
  value,
  onChange,
}: {
  village: VillageProps;
  value: DrillKind;
  onChange: (kind: DrillKind) => void;
}) {
  return (
    <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label="置くドリル">
      {DRILL_KINDS.map((kind) => {
        const ore = oreOf(village, kind);
        const active = kind === value;
        return (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(kind)}
            className={`flex flex-col items-center gap-0.5 rounded-md border px-1 py-1.5 text-[11px] transition ${
              active ? "border-accent bg-accent/15 text-ink-1" : "border-line text-ink-3"
            }`}
          >
            <OreIcon color={ore.color} className="h-5 w-5" />
            <span className="truncate">{drillName(village, kind)}</span>
            <span className="tabular-nums">{compact(Math.floor(DRILL_YIELD_BY_KIND[kind] * DRILL_MAX_HOURS))}/{DRILL_MAX_HOURS}時間</span>
          </button>
        );
      })}
    </div>
  );
}

const REASON_TEXT: Record<string, string> = {
  slot: "先に前の枠を開く",
  max: "このドリルは最大まで強化した",
};

/** 押したドリルの枠の中身：土地を買う／建てる・強化する。進めるには定着語数も要る */
function DrillDetail({ village, slot }: { village: VillageProps; slot: number }) {
  const d = village.drills;
  const opened = slot < d.slots;
  const level = d.levels[slot] ?? 0;
  const block = d.blocked[slot];
  const needed = d.retainedNeeded;
  // 空いた枠に置くドリルの種類（建てるまでの選択）
  const [kind, setKind] = useState<DrillKind>("iron");
  const placed = level > 0 ? d.kinds[slot] : null;

  return (
    <motion.div
      key={`drill-${slot}`}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="stone-panel flex flex-col gap-2 p-3"
    >
      <div className="flex items-center gap-2">
        {placed && <OreIcon color={oreOf(village, placed).color} className="h-4 w-4" />}
        <span className="text-sm text-ink-1">
          {placed ? drillName(village, placed) : `ドリルの枠 ${slot + 1}`}
        </span>
        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] tabular-nums text-ink-2">
          {opened ? `Lv ${level} / ${DRILL_LEVEL_MAX}` : "未開放"}
        </span>
        <span className="ml-auto text-[11px] tabular-nums text-ink-3">
          全体 {d.totalLevel} / {DRILL_STEPS}
        </span>
      </div>
      {!opened ? (
        slot === d.slots && d.landCost ? (
          <>
            <span className="text-xs text-ink-3">土地代（金）を払うと、この枠にドリルを置ける</span>
            <CostBars lines={d.landCost} />
            <BuildButton label="土地を買う" disabled={!village.ready || !d.landAffordable} onClick={d.onOpen} />
          </>
        ) : (
          <span className="text-xs text-ink-3">{REASON_TEXT.slot}</span>
        )
      ) : d.stepCost ? (
        <>
          {level === 0 && <DrillKindPicker village={village} value={kind} onChange={setKind} />}
          {needed !== null && <RetainedBar have={d.retained} need={needed} />}
          <CostBars lines={d.stepCost} />
          <BuildButton
            label={level === 0 ? `${drillName(village, kind)}を置く` : "強化する"}
            disabled={!village.ready || block !== "ok"}
            onClick={() => d.onUpgrade(slot, kind)}
          />
          {block === "max" && <span className="text-xs text-ink-3">{REASON_TEXT.max}</span>}
        </>
      ) : (
        <span className="text-xs text-ink-3">全部のドリルを最大まで強化した</span>
      )}
    </motion.div>
  );
}

/** ドリルの稼働：たまっている鉱石と回収。石炭が足りなければ動く時間が縮む */
function DrillSummary({ village, now }: { village: VillageProps; now: number }) {
  const d = village.drills;
  const report = d.report(now);
  const ores = village.resources.filter((r) => (report.yields[r.id] ?? 0) > 0);
  const running = d.totalLevel > 0;
  const starved = running && report.hours > 0 && report.runRatio < 1;
  return (
    <div className="stone-panel flex flex-col gap-2 p-3">
      <div className="flex items-center gap-2 text-xs text-ink-2">
        <span className="text-sm text-ink-1">ドリル</span>
        <span className="tabular-nums text-ink-3">
          たまり {report.hours.toFixed(1)} / {DRILL_MAX_HOURS} 時間
        </span>
        <span className="ml-auto flex items-center gap-1 tabular-nums">
          <OreIcon color={village.resources.find((r) => r.id === "coal")?.color ?? "#555"} className="h-3.5 w-3.5" />
          {compact(d.coal)}
          {report.fuelUsed > 0 && <span className="text-ink-3">（−{compact(report.fuelUsed)}）</span>}
        </span>
      </div>
      {running ? (
        <>
          <div className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-ink-1">
            {ores.length === 0 ? (
              <span className="text-ink-3">まだ何もたまっていない</span>
            ) : (
              ores.map((r) => (
                <span key={r.id} className="flex items-center gap-1">
                  <OreIcon color={r.color} className="h-4 w-4" />+{compact(report.yields[r.id] ?? 0)}
                </span>
              ))
            )}
          </div>
          {starved && (
            <span className="text-xs text-accent">
              石炭が足りない。動いた時間は {Math.round(report.runRatio * 100)}%（石炭は手掘りで貯まる）
            </span>
          )}
          <BuildButton label="回収する" disabled={!village.ready || ores.length === 0} onClick={d.onCollect} />
        </>
      ) : (
        <span className="text-xs text-ink-3">ドリルを1台建てると、放っておいても鉱石がたまる（石炭を使う）</span>
      )}
    </div>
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
          <RetainedBar have={village.retained} need={next.retainedNeeded} />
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
