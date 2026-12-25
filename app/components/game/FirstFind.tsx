"use client";

import { motion, useReducedMotion } from "framer-motion";
import { discoveryOf, type DiscoveryMotif } from "@/lib/discovery";
import type { SlotDig } from "./Mine";

/** 絵が流れて消えるまで（秒） */
const FX_SEC = 1.8;
const RAINBOW = ["#ff5d6c", "#ffb347", "#ffe45c", "#5ed68a", "#4aa8ff", "#a77bff"];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/**
 * 初発見の演出（lib/discovery.ts）。初めて手に入れた設問の石板だけに、その石の絵を1度流し、
 * ひとことの札を下の縁に残す。絶対配置・transform・不透明度だけで、石板の高さも入力も止めない。
 */
export default function FirstFind({ dig }: { dig: SlotDig | undefined }) {
  const still = useReducedMotion();
  const discovery = dig && !dig.missed ? discoveryOf(dig.find) : null;
  if (!discovery) return null;
  return (
    <>
      {!still && (
        <motion.svg
          viewBox="0 0 200 120"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden rounded"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.75, 0.75, 0] }}
          transition={{ duration: FX_SEC, times: [0, 0.12, 0.6, 1] }}
          aria-hidden
        >
          <Motif motif={discovery.motif} color={discovery.color} />
        </motion.svg>
      )}
      <motion.span
        className="pointer-events-none absolute -bottom-1.5 right-2 whitespace-nowrap rounded bg-[#12141a] px-1.5 text-[11px] leading-4 text-white"
        style={{ boxShadow: `0 0 0 1.5px ${discovery.color}` }}
        initial={still ? false : { opacity: 0, y: 6, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, delay: 0.5, ease: "easeOut" }}
        aria-live="polite"
      >
        <span className="mr-1 text-[#ffd54a]">初発見</span>
        {discovery.line}
      </motion.span>
    </>
  );
}

function Motif({ motif, color }: { motif: DiscoveryMotif; color: string }) {
  const once = { duration: FX_SEC * 0.8, ease: "easeOut" as const };
  switch (motif) {
    case "ember": // 熾火がゆっくり立ちのぼる
      return range(14).map((i) => (
        <motion.circle key={i} cx={10 + i * 14} cy={118} r={2 + (i % 3)} fill={i % 2 ? "#ff8a3c" : color}
          animate={{ y: -50 - ((i * 23) % 60), x: (i % 2 ? 1 : -1) * 8 }} transition={{ ...once, delay: (i % 5) * 0.08 }} />
      ));
    case "spark": // 中央から火花が弾ける
      return range(16).map((i) => {
        const a = (i / 16) * Math.PI * 2;
        return (
          <motion.path key={i} d="M0 0l8 0" stroke={i % 3 ? color : "#ffe9a8"} strokeWidth={2.5} strokeLinecap="round"
            initial={{ x: 100, y: 60, rotate: (a * 180) / Math.PI }}
            animate={{ x: 100 + Math.cos(a) * 95, y: 60 + Math.sin(a) * 60 }} transition={{ ...once, duration: 0.8 }} />
        );
      });
    case "flame": // 下から炎が立つ
      return range(9).map((i) => (
        <motion.path key={i} d="M0 0q-11 -16 0 -40q11 24 0 40z" fill={i % 2 ? "#ffb04a" : color} opacity={0.75}
          initial={{ x: 12 + i * 22, y: 150, scale: 0.8 }} animate={{ y: [150, 116, 122, 112], scale: 1.1 + (i % 3) * 0.35 }}
          transition={{ ...once, delay: (i % 4) * 0.06 }} />
      ));
    case "wave": // 波が横切る
      return range(3).map((i) => (
        <motion.path key={i} d="M-200 0q25 -16 50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0V90H-200z" fill={color} opacity={0.35}
          initial={{ x: -60 + i * 20, y: 125 }} animate={{ x: 60 - i * 30, y: 55 + i * 18 }} transition={once} />
      ));
    case "ripple": // 水面に輪が広がる
      return range(4).map((i) => (
        <motion.circle key={i} cx={100} cy={60} fill="none" stroke={color} strokeWidth={4}
          initial={{ r: 2, opacity: 1 }} animate={{ r: 100, opacity: 0 }} transition={{ ...once, delay: i * 0.18 }} />
      ));
    case "star": // 六本の光が走る
      return (
        <motion.g style={{ originX: "100px", originY: "60px" }} initial={{ scale: 0.1, rotate: -25 }}
          animate={{ scale: [0.1, 1.25, 1], rotate: 0 }} transition={once}>
          <circle cx={100} cy={60} r={34} fill={color} opacity={0.7} />
          {range(3).map((i) => (
            <path key={i} d="M10 60L100 56L190 60L100 64z" fill="#fff" transform={`rotate(${i * 60} 100 60)`} />
          ))}
        </motion.g>
      );
    case "eye": // 縦の光の筋が開く
      return (
        <>
          <ellipse cx={100} cy={60} rx={80} ry={40} fill={color} opacity={0.75} />
          <motion.ellipse cx={100} cy={60} ry={39} fill="#fff6cf" initial={{ rx: 1 }} animate={{ rx: [1, 26, 5, 9] }} transition={once} />
        </>
      );
    case "shift": // 左右で色が入れ替わる
      return (
        <>
          <motion.path d="M-60 0H130L90 120H-60z" fill={color} opacity={0.6} initial={{ x: -140 }} animate={{ x: [-140, 0, 130] }} transition={once} />
          <motion.path d="M130 0H280V120H90z" fill={COMPLEMENT[color] ?? "#d94f7a"} opacity={0.6} initial={{ x: 140 }} animate={{ x: [140, 0, -20] }} transition={once} />
        </>
      );
    case "play": // 虹の斑がちらちら入れ替わる
      return (
        <>
          <rect width={200} height={120} fill={color} opacity={0.6} />
          {range(18).map((i) => (
            <motion.path key={i} d="M0 -9l10 7l-4 12h-13l-3 -11z" fill={RAINBOW[i % 6]}
              initial={{ x: 12 + ((i * 53) % 180), y: 12 + ((i * 37) % 100), opacity: 0 }}
              animate={{ opacity: [0, 1, 0.1, 0.9] }} transition={{ ...once, delay: (i % 6) * 0.07 }} />
          ))}
        </>
      );
    case "petal": // 花びらが舞い落ちる
      return range(12).map((i) => (
        <motion.path key={i} d="M0 0q9 -9 15 0q-6 9 -15 0z" fill={color}
          initial={{ x: 5 + i * 17, y: -15, rotate: i * 40 }}
          animate={{ x: 5 + i * 17 + (i % 2 ? 18 : -14), y: 70 + ((i * 19) % 60), rotate: i * 40 + 200 }}
          transition={{ ...once, delay: (i % 4) * 0.1 }} />
      ));
    case "sun": // 光条が回る
      return (
        <motion.g style={{ originX: "100px", originY: "60px" }} initial={{ rotate: -40, scale: 0.3 }} animate={{ rotate: 15, scale: 1 }} transition={once}>
          {range(12).map((i) => (
            <path key={i} d="M100 60L240 48V72z" fill={color} opacity={0.6} transform={`rotate(${i * 30} 100 60)`} />
          ))}
          <circle cx={100} cy={60} r={22} fill="#fff3c4" />
        </motion.g>
      );
    case "moon": // 月が弧を描いて渡る
      return (
        <>
          <rect width={200} height={120} fill="#1c2440" opacity={0.45} />
          <motion.g initial={{ x: 10, y: 100 }} animate={{ x: [10, 100, 180], y: [100, 38, 60] }} transition={once}>
            <circle r={30} fill={color} opacity={0.35} />
            <circle r={17} fill={color} />
          </motion.g>
        </>
      );
    case "prism": // 光が結晶を抜けて虹に分かれる
      return (
        <>
          <motion.path d="M-10 60H100" stroke="#fff" strokeWidth={5} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35 }} />
          <path d="M100 30L126 60L100 90L74 60z" fill={color} stroke="#12141a" strokeWidth={2} />
          {RAINBOW.map((c, i) => (
            <motion.path key={c} d={`M112 60L215 ${15 + i * 18}`} stroke={c} strokeWidth={6} initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.35 + i * 0.05 }} />
          ))}
        </>
      );
    case "band": // 縞が内側から重なっていく
      return range(6).map((i) => (
        <motion.ellipse key={i} cx={100} cy={60} rx={18 + i * 18} ry={9 + i * 11} fill="none" stroke={i % 2 ? "#f3e7d3" : color}
          strokeWidth={8} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 0.8, scale: 1 }}
          style={{ originX: "100px", originY: "60px" }} transition={{ duration: 0.35, delay: i * 0.12 }} />
      ));
    case "night": // 夜空に金の粒が灯る
      return (
        <>
          <rect width={200} height={120} fill={color} opacity={0.7} />
          {range(20).map((i) => (
            <motion.circle key={i} cx={8 + ((i * 61) % 186)} cy={8 + ((i * 43) % 104)} fill="#ffe08a"
              initial={{ r: 0 }} animate={{ r: [0, 3.4, 1.6] }} transition={{ duration: 0.6, delay: i * 0.045 }} />
          ))}
        </>
      );
    case "bolt": // 稲妻が走る
      return ["M10 20L60 55L48 62L110 80L98 88L190 110", "M190 8L135 42L150 48L85 60L100 68L20 100"].map((d, i) => (
        <motion.path key={d} d={d} fill="none" stroke={i ? "#fff" : color} strokeWidth={5} strokeLinejoin="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1, opacity: [1, 0.2, 1, 0.3, 1] }} transition={{ duration: 0.7, delay: i * 0.25 }} />
      ));
  }
}

/** 色が入れ替わる石の、もう一方の色（アレキサンドライトの赤など） */
const COMPLEMENT: Record<string, string> = {
  "#3c8c78": "#c02c4c",
  "#5a5cae": "#d8c89a",
  "#5a7d92": "#3aa0ff",
  "#a98fe0": "#6ff0c0",
};
