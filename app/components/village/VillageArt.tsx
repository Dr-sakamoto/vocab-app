"use client";

import { motion } from "framer-motion";

/**
 * 集落の絵（建物・ツルハシ・機能のアイコン）。文字を読ませずに
 * 「何が建っていて、何が建てられて、次に何が要るか」を見せるためのもの。
 * 建物は斜め上から見たアイソメ（2.5D）で描く。線は採掘の絵と同じ --mine-outline で縁取る。
 */

export type BuildingKind = "survey" | "dressing" | "prospect" | "refinery";

const OUTLINE = "var(--mine-outline)";

/** アイソメ：平面の (x, y) と高さ z を、建物の絵の座標（接地点が (32, 48)）へ写す */
const K = 0.9;
function pt(x: number, y: number, z = 0): string {
  return `${(32 + (x - y) * K).toFixed(1)},${(48 + ((x + y) * K) / 2 - z).toFixed(1)}`;
}
function poly(...points: [number, number, number][]): string {
  return points.map(([x, y, z]) => pt(x, y, z)).join(" ");
}

/**
 * 建物のドット絵（public/sprites/building-*.png、48×48、アイソメ 2:1）。
 * ドット絵の接地点 (24, 36) を、この絵の接地点 (32, 48) へ合わせて SPRITE_SCALE 倍で置く。
 */
const SPRITE_SCALE = 1.5;
const SPRITE_SIZE = 48 * SPRITE_SCALE;
const SPRITE_X = 32 - 24 * SPRITE_SCALE;
const SPRITE_Y = 48 - 36 * SPRITE_SCALE;

function Sprite({ id }: { id: string }) {
  return (
    <image
      href={`/sprites/${id}.png`}
      x={SPRITE_X}
      y={SPRITE_Y}
      width={SPRITE_SIZE}
      height={SPRITE_SIZE}
      style={{ imageRendering: "pixelated" }}
    />
  );
}

/** 増産所の煙突から上がる煙（建っているときだけ）。煙突の口はドット絵の (32, 4) */
function RefinerySmoke() {
  const sx = SPRITE_X + 32 * SPRITE_SCALE;
  const sy = SPRITE_Y + 4 * SPRITE_SCALE;
  return (
    <>
      {[0, 1].map((i) => (
        <motion.circle
          key={i}
          r="3"
          fill="var(--mine-cloud)"
          initial={{ cx: sx, cy: sy - 2, opacity: 0.8 }}
          animate={{ cx: [sx, sx + 7], cy: [sy - 2, sy - 15], opacity: [0.8, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, delay: i * 1.1 }}
        />
      ))}
    </>
  );
}

/**
 * 建物の絵（接地点が (32, 48) の 64×60 の座標）。建っていれば色付き、
 * まだなら薄い影と足場（建てられるなら影が脈打つ）。
 */
export function BuildingArt({
  kind,
  built,
  affordable = false,
}: {
  kind: BuildingKind;
  built: boolean;
  affordable?: boolean;
  level?: number;
}) {
  return (
    <g>
      {/* 足元の影 */}
      <polygon points={poly([-17, -17, 0], [17, -17, 0], [17, 17, 0], [-17, 17, 0])} fill="#000" opacity="0.12" />
      {built ? (
        <>
          <Sprite id={`building-${kind}`} />
          {kind === "refinery" && <RefinerySmoke />}
        </>
      ) : (
        <>
          <motion.g
            style={{ filter: "grayscale(1)" }}
            initial={{ opacity: 0.25 }}
            animate={affordable ? { opacity: [0.3, 0.75, 0.3] } : { opacity: 0.25 }}
            transition={affordable ? { duration: 1.6, repeat: Infinity } : { duration: 0 }}
          >
            <Sprite id={`building-${kind}`} />
          </motion.g>
          <Sprite id="building-scaffold" />
        </>
      )}
    </g>
  );
}

/** 建物1棟だけを単独で見せる（施設の詳細欄）。 */
export function Building({
  kind,
  built,
  affordable = false,
  level = 0,
  className = "h-20 w-20",
}: {
  kind: BuildingKind;
  built: boolean;
  affordable?: boolean;
  level?: number;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 64 60" className={`overflow-visible ${className}`} aria-hidden>
      <BuildingArt kind={kind} built={built} affordable={affordable} level={level} />
    </svg>
  );
}

/** ツルハシの頭の色（石・鉄・鋼・金剛） */
const PICK_HEAD = ["#8b8680", "#b5694a", "#7f93a8", "#7fe0f0"];

/** ツルハシの絵。段で頭の色が変わる。金剛は光る */
export function PickaxeArt({ level, className = "h-12 w-12" }: { level: number; className?: string }) {
  const head = PICK_HEAD[level] ?? PICK_HEAD[0];
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <path d="M10 34L30 10" stroke="#8a5b3b" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M10 34L30 10" stroke={OUTLINE} strokeWidth="0.8" strokeLinecap="round" opacity="0.6" />
      <path
        d="M14 9q12-6 22 6q-9-4-14-2q-4-1-8-4z"
        fill={head}
        stroke={OUTLINE}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {level === 3 && (
        <motion.path
          d="M33 6l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"
          fill="#fff"
          animate={{ opacity: [0, 1, 0], scale: [0.6, 1.2, 0.6] }}
          style={{ originX: "33px", originY: "9px" }}
          transition={{ duration: 1.4, repeat: Infinity }}
        />
      )}
    </svg>
  );
}

/** ドリルの小さな絵（集落の手前に建つやぐらと同じ色）。坑道の断面の上の目標に使う */
export function DrillIcon({ className = "h-12 w-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <g stroke={OUTLINE} strokeWidth="1.4" strokeLinejoin="round">
        <polygon points="6,28 20,34 34,28 20,22" fill="#9aa3ad" />
        <polygon points="6,28 20,34 20,38 6,32" fill="#6f7882" />
        <polygon points="34,28 20,34 20,38 34,32" fill="#58616b" />
        <polygon points="13,27 20,6 27,27" fill="#d9a441" />
        <polygon points="16,7 24,7 20,1" fill="#cfd6dd" />
      </g>
    </svg>
  );
}

/** 施設で開く機能のアイコン（進捗＝棒グラフ、フラッシュ＝稲妻、精錬＝下限が上がる矢印） */
export function FeatureIcon({
  kind,
  className = "h-4 w-4",
}: {
  kind: BuildingKind;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {kind === "survey" && (
        <>
          <path d="M4 19V10" />
          <path d="M11 19V5" />
          <path d="M18 19v-7" />
        </>
      )}
      {(kind === "dressing" || kind === "prospect") && <path d="M13 2L4 14h7l-1 8 9-12h-7z" />}
      {kind === "dressing" && <path d="M18 3l4 4M22 3l-4 4" stroke="var(--negative)" />}
      {kind === "prospect" && <path d="M20 2v6M17 5h6" stroke="var(--positive)" />}
      {kind === "refinery" && (
        <>
          <path d="M4 20h16" />
          <path d="M12 16V4M7 9l5-5 5 5" />
        </>
      )}
    </svg>
  );
}
