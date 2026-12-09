"use client";

import { motion } from "framer-motion";

/**
 * 集落の絵（建物・ツルハシ・機能のアイコン）。文字を読ませずに
 * 「何が建っていて、何が建てられて、次に何が要るか」を見せるためのもの。
 * 線は採掘の絵と同じ --mine-outline で縁取る。
 */

export type BuildingKind = "survey" | "dressing" | "prospect" | "refinery";

const OUTLINE = "var(--mine-outline)";

/** 記録所：小屋と、三脚に載った測量機、旗 */
function Survey() {
  return (
    <g stroke={OUTLINE} strokeWidth="1.6" strokeLinejoin="round">
      <path d="M8 34l12-10 12 10v20H8z" fill="#e9dcc3" />
      <path d="M5 35l15-13 15 13" fill="none" stroke="#a3192c" strokeWidth="3" strokeLinecap="round" />
      <rect x="16" y="42" width="8" height="12" fill="#8a5b3b" />
      <rect x="11" y="36" width="5" height="5" fill="#9fe3ef" />
      {/* 三脚と測量機 */}
      <path d="M46 54l4-16 4 16M50 38v16" fill="none" strokeWidth="1.4" />
      <rect x="45" y="32" width="10" height="6" rx="1" fill="#f5e03b" />
      <circle cx="56" cy="35" r="1.6" fill="#3b6ea5" />
      {/* 旗 */}
      <path d="M36 54V14" fill="none" />
      <path d="M36 14h12l-3 4 3 4H36z" fill="#2fbf71" />
    </g>
  );
}

/** 苦手特訓場：屋根付きの作業小屋と、鉱石を運ぶ斜めのベルト */
function Dressing() {
  return (
    <g stroke={OUTLINE} strokeWidth="1.6" strokeLinejoin="round">
      <path d="M26 30h30v24H26z" fill="#c9b79a" />
      <path d="M23 30l18-10 18 10z" fill="#6b6b70" />
      <rect x="36" y="40" width="10" height="14" fill="#4a3332" />
      {/* ベルトコンベア */}
      <path d="M4 52l26-18" fill="none" strokeWidth="5" stroke="#3a3a40" strokeLinecap="round" />
      <path d="M4 52l26-18" fill="none" strokeWidth="1.2" stroke="#8b8b8b" strokeDasharray="2 2" />
      <circle cx="10" cy="45" r="2.4" fill="#b5694a" />
      <circle cx="17" cy="40" r="2.4" fill="#6b6b70" />
      <circle cx="24" cy="35" r="2.4" fill="#d08a4e" />
      <path d="M6 54v-3M28 54V36" fill="none" />
    </g>
  );
}

/** 新語の発掘場：鉄骨の櫓とドリル */
function Prospect() {
  return (
    <g stroke={OUTLINE} strokeWidth="1.6" strokeLinejoin="round" fill="none">
      <path d="M20 54L32 8l12 46" stroke="#a3192c" strokeWidth="2.4" />
      <path d="M24 40h16M26 30h12M28 20h8M24 40l14-10M40 40L26 30M26 30l10-10M38 30L28 20" stroke="#a3192c" strokeWidth="1.2" />
      <rect x="29" y="5" width="6" height="4" fill="#f5e03b" />
      <path d="M32 9v40" stroke="#7a7a7a" strokeWidth="2" />
      <path d="M29 49l3 6 3-6z" fill="#c9cfd6" />
      <rect x="44" y="44" width="14" height="10" fill="#3b6ea5" />
      <path d="M47 44v-4h8v4" fill="#3b6ea5" />
    </g>
  );
}

/** 増産所：レンガの炉と煙突。建っていれば火と煙が動く。段が高いほど煙突が高い */
function Refinery({ built, level }: { built: boolean; level: number }) {
  const stack = Math.min(16, 4 + level * 2);
  return (
    <g stroke={OUTLINE} strokeWidth="1.6" strokeLinejoin="round">
      <rect x="42" y={22 - stack} width="8" height={20 + stack} fill="#8e3b35" />
      <path d="M10 54V30q15-12 30 0v24z" fill="#b5694a" />
      <path d="M14 36h22M12 44h26" fill="none" strokeWidth="0.9" stroke="#7a3a2e" />
      <path d="M19 54v-9a6 6 0 0 1 12 0v9z" fill="#2c2d33" />
      {built && (
        <>
          <motion.path
            d="M21 54q4-10 4-6q4-6 4 6z"
            fill="#ffb020"
            stroke="none"
            animate={{ scaleY: [1, 1.25, 0.9, 1] }}
            style={{ originX: "25px", originY: "54px" }}
            transition={{ duration: 0.8, repeat: Infinity }}
          />
          {[0, 1].map((i) => (
            <motion.circle
              key={i}
              cx="46"
              r="3.2"
              fill="var(--mine-cloud)"
              stroke="none"
              initial={{ cy: 18 - stack, opacity: 0.8 }}
              animate={{ cy: [18 - stack, 2 - stack / 2], opacity: [0.8, 0], cx: [46, 52] }}
              transition={{ duration: 2.2, repeat: Infinity, delay: i * 1.1 }}
            />
          ))}
        </>
      )}
    </g>
  );
}

/**
 * 建物1棟。建っていれば色付き、まだなら薄い影と足場（建てられるなら影が脈打つ）。
 */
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
    <svg viewBox="0 0 64 60" className={`overflow-visible ${className}`} aria-hidden>
      {built ? (
        art
      ) : (
        <motion.g
          style={{ filter: "grayscale(1)" }}
          initial={{ opacity: 0.25 }}
          animate={affordable ? { opacity: [0.3, 0.75, 0.3] } : { opacity: 0.25 }}
          transition={affordable ? { duration: 1.6, repeat: Infinity } : { duration: 0 }}
        >
          {art}
        </motion.g>
      )}
      {!built && (
        /* 足場：まだ建っていない印 */
        <g stroke="#c8a24a" strokeWidth="1.4" fill="none" opacity="0.9">
          <path d="M8 56V24M56 56V24M8 24h48M8 40h48M8 24l16 16M24 24l16 16M40 24l16 16" />
        </g>
      )}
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
