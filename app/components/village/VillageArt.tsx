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

interface Tone {
  top: string;
  left: string;
  right: string;
}

/** 直方体。見えるのは上面と、手前の2面（左＝y が大きい側、右＝x が大きい側） */
function Box({
  x0,
  y0,
  x1,
  y1,
  z0 = 0,
  z1,
  tone,
}: {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  z0?: number;
  z1: number;
  tone: Tone;
}) {
  return (
    <g>
      <polygon points={poly([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1])} fill={tone.right} />
      <polygon points={poly([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1])} fill={tone.left} />
      <polygon points={poly([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1])} fill={tone.top} />
    </g>
  );
}

/** 寄棟の屋根（四角錐）。壁の上に載せる */
function Roof({
  x0,
  y0,
  x1,
  y1,
  z,
  h,
  over = 2,
  tone,
}: {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  z: number;
  h: number;
  over?: number;
  tone: Tone;
}) {
  const apex: [number, number, number] = [(x0 + x1) / 2, (y0 + y1) / 2, z + h];
  return (
    <g>
      <polygon
        points={poly([x1 + over, y0 - over, z], [x1 + over, y1 + over, z], apex)}
        fill={tone.right}
      />
      <polygon
        points={poly([x0 - over, y1 + over, z], [x1 + over, y1 + over, z], apex)}
        fill={tone.left}
      />
    </g>
  );
}

const WALL: Tone = { top: "#f3ead6", left: "#e0d2b5", right: "#c9b996" };
const STONE: Tone = { top: "#d6c7ac", left: "#bda98a", right: "#a69372" };
const BRICK: Tone = { top: "#c97d5d", left: "#b5694a", right: "#8e4a38" };
const BLUE: Tone = { top: "#5b8ec5", left: "#3b6ea5", right: "#2d557f" };

/** 記録所：小屋と、測量機、旗 */
function Survey() {
  return (
    <g stroke={OUTLINE} strokeWidth="1" strokeLinejoin="round">
      <Box x0={-12} y0={-12} x1={6} y1={6} z1={13} tone={WALL} />
      <Roof x0={-12} y0={-12} x1={6} y1={6} z={13} h={10} tone={{ top: "#c23a4a", left: "#c23a4a", right: "#a3192c" }} />
      <polygon points={poly([-6, 6, 0], [0, 6, 0], [0, 6, 8], [-6, 6, 8])} fill="#8a5b3b" />
      <polygon points={poly([6, -6, 5], [6, 0, 5], [6, 0, 10], [6, -6, 10])} fill="#9fe3ef" />
      {/* 測量機（三脚の上の黄色い箱） */}
      <path d={`M${pt(11, 5, 7)}L${pt(8, 2, 0)}M${pt(11, 5, 7)}L${pt(15, 2, 0)}M${pt(11, 5, 7)}L${pt(12, 10, 0)}`} fill="none" />
      <Box x0={9} y0={3} x1={14} y1={8} z0={7} z1={11} tone={{ top: "#f8ea6a", left: "#f5e03b", right: "#cdb92c" }} />
      {/* 旗 */}
      <path d={`M${pt(10, -12, 0)}L${pt(10, -12, 30)}`} fill="none" />
      <polygon points={poly([10, -12, 30], [10, -5, 27], [10, -12, 24])} fill="#2fbf71" />
    </g>
  );
}

/** 苦手特訓場：屋根付きの作業小屋と、鉱石を運ぶベルト */
function Dressing() {
  return (
    <g stroke={OUTLINE} strokeWidth="1" strokeLinejoin="round">
      <Box x0={-14} y0={-14} x1={2} y1={2} z1={11} tone={STONE} />
      <Roof x0={-14} y0={-14} x1={2} y1={2} z={11} h={8} tone={{ top: "#7a7a80", left: "#7a7a80", right: "#5c5c62" }} />
      <polygon points={poly([-9, 2, 0], [-3, 2, 0], [-3, 2, 7], [-9, 2, 7])} fill="#4a3332" />
      {/* ベルトコンベアと、運ばれる鉱石 */}
      <path d={`M${pt(6, 5, 0)}L${pt(6, 5, 3)}M${pt(17, 5, 0)}L${pt(17, 5, 3)}`} fill="none" strokeWidth="1.4" />
      <Box x0={4} y0={3} x1={19} y1={8} z0={3} z1={5} tone={{ top: "#4a4a52", left: "#2c2c31", right: "#222226" }} />
      {[
        [7, "#b5694a"],
        [11.5, "#6b6b70"],
        [16, "#d08a4e"],
      ].map(([x, color]) => {
        const [cx, cy] = pt(x as number, 5.5, 7.2).split(",");
        return <circle key={x as number} cx={cx} cy={cy} r="2.2" fill={color as string} />;
      })}
    </g>
  );
}

/** 新語の発掘場：鉄骨の櫓とドリル */
function Prospect() {
  const level = (z: number) => 9 - (6 * z) / 32;
  const ring = (z: number) => {
    const h = level(z);
    return poly([-h, -h, z], [h, -h, z], [h, h, z], [-h, h, z]);
  };
  return (
    <g stroke={OUTLINE} strokeWidth="1" strokeLinejoin="round">
      <Box x0={10} y0={2} x1={17} y1={10} z1={7} tone={BLUE} />
      <g fill="none" stroke="#a3192c" strokeWidth="1.8" strokeLinecap="round">
        <path d={`M${pt(-9, -9, 0)}L${pt(-3, -3, 32)}M${pt(9, -9, 0)}L${pt(3, -3, 32)}M${pt(9, 9, 0)}L${pt(3, 3, 32)}M${pt(-9, 9, 0)}L${pt(-3, 3, 32)}`} />
        <polygon points={ring(11)} strokeWidth="1.1" />
        <polygon points={ring(22)} strokeWidth="1.1" />
        <path
          d={`M${pt(9, 9, 0)}L${pt(level(11), -level(11), 11)}M${pt(level(11), level(11), 11)}L${pt(-level(22), level(22), 22)}M${pt(-9, 9, 0)}L${pt(level(11), level(11), 11)}`}
          strokeWidth="0.9"
        />
      </g>
      <path d={`M${pt(0, 0, 32)}L${pt(0, 0, 7)}`} fill="none" stroke="#7a7a7a" strokeWidth="2" />
      <polygon points={poly([-1.5, 0, 7], [1.5, 0, 7], [0, 0, 1])} fill="#c9cfd6" />
      <Box x0={-4} y0={-4} x1={4} y1={4} z0={32} z1={36} tone={{ top: "#f8ea6a", left: "#f5e03b", right: "#cdb92c" }} />
    </g>
  );
}

/** 増産所：レンガの炉と煙突。建っていれば火と煙が動く。段が高いほど煙突が高い */
function Refinery({ built, level }: { built: boolean; level: number }) {
  const stack = Math.min(14, 2 + level * 2);
  const top = 22 + stack;
  const [fx, fy] = pt(-5, 8, 0).split(",").map(Number);
  const [sx, sy] = pt(8.5, -3.5, top).split(",").map(Number);
  return (
    <g stroke={OUTLINE} strokeWidth="1" strokeLinejoin="round">
      <Box x0={-14} y0={-8} x1={4} y1={8} z1={16} tone={BRICK} />
      <Box x0={-15} y0={-9} x1={5} y1={9} z0={16} z1={18} tone={{ top: "#8b8b92", left: "#6b6b70", right: "#505056" }} />
      <polygon points={poly([-9, 8, 0], [-1, 8, 0], [-1, 8, 9], [-9, 8, 9])} fill="#2c2d33" />
      <Box x0={6} y0={-6} x1={11} y1={-1} z1={top} tone={{ top: "#a8493f", left: "#8e3b35", right: "#6e2c28" }} />
      {built && (
        <>
          <motion.polygon
            points={poly([-8, 8, 0], [-5, 8, 7], [-2, 8, 0])}
            fill="#ffb020"
            stroke="none"
            animate={{ scaleY: [1, 1.25, 0.9, 1] }}
            style={{ originX: `${fx}px`, originY: `${fy}px` }}
            transition={{ duration: 0.8, repeat: Infinity }}
          />
          {[0, 1].map((i) => (
            <motion.circle
              key={i}
              r="3"
              fill="var(--mine-cloud)"
              stroke="none"
              initial={{ cx: sx, cy: sy - 3, opacity: 0.8 }}
              animate={{ cx: [sx, sx + 7], cy: [sy - 3, sy - 16], opacity: [0.8, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, delay: i * 1.1 }}
            />
          ))}
        </>
      )}
    </g>
  );
}

/** 足場：まだ建っていない印（四隅の柱と、横木と、筋交い） */
function Scaffold() {
  const c = 13;
  const z = 24;
  return (
    <g stroke="#c8a24a" strokeWidth="1.3" fill="none" opacity="0.95" strokeLinecap="round">
      <path d={`M${pt(-c, -c, 0)}L${pt(-c, -c, z)}M${pt(c, -c, 0)}L${pt(c, -c, z)}M${pt(c, c, 0)}L${pt(c, c, z)}M${pt(-c, c, 0)}L${pt(-c, c, z)}`} />
      <polygon points={poly([-c, -c, z], [c, -c, z], [c, c, z], [-c, c, z])} />
      <polygon points={poly([-c, -c, z / 2], [c, -c, z / 2], [c, c, z / 2], [-c, c, z / 2])} />
      <path d={`M${pt(c, -c, 0)}L${pt(c, c, z)}M${pt(-c, c, 0)}L${pt(c, c, z)}`} />
    </g>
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
  level = 0,
}: {
  kind: BuildingKind;
  built: boolean;
  affordable?: boolean;
  level?: number;
}) {
  const art =
    kind === "survey" ? (
      <Survey />
    ) : kind === "dressing" ? (
      <Dressing />
    ) : kind === "prospect" ? (
      <Prospect />
    ) : (
      <Refinery built={built} level={level} />
    );
  return (
    <g>
      {/* 足元の影 */}
      <polygon points={poly([-17, -17, 0], [17, -17, 0], [17, 17, 0], [-17, 17, 0])} fill="#000" opacity="0.12" />
      {built ? (
        art
      ) : (
        <>
          <motion.g
            style={{ filter: "grayscale(1)" }}
            initial={{ opacity: 0.25 }}
            animate={affordable ? { opacity: [0.3, 0.75, 0.3] } : { opacity: 0.25 }}
            transition={affordable ? { duration: 1.6, repeat: Infinity } : { duration: 0 }}
          >
            {art}
          </motion.g>
          <Scaffold />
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
