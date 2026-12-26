"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { discoveryOf, discoveryTiming } from "@/lib/discovery";
import { SlotFind, type SlotDig } from "./Mine";
import OreSprite, { oreSpriteMask } from "./OreSprite";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** 背負う光の色。黒い石（オニキス・石炭など）は、影が浮かぶように白を混ぜる */
function glowOf(color: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return 0.3 * r + 0.59 * g + 0.11 * b < 80 ? `color-mix(in srgb, ${color} 45%, #dfe6ff)` : color;
}

/**
 * 初発見の演出（lib/discovery.ts）。溜め → 開放 → 見せ場 → 収まる の4拍を石板の中で1度だけ流し、
 * 終わりに当たりの行（SlotFind）と、ひとことの札を残す。流れはどの石も同じで、違いはドット絵が見せる。
 * 絶対配置・transform・不透明度だけで動かし、石板の高さも入力も止めない。押すものも無い。
 */
export default function FirstFind({ dig }: { dig: SlotDig }) {
  const still = useReducedMotion() === true;
  const discovery = discoveryOf(dig.find);
  const timing = discoveryTiming(dig.find);
  const [settled, setSettled] = useState(false);
  const [ended, setEnded] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  /** 石が最後に収まる位置（札の右端の小さな絵。舞台の石の中心からのずれ） */
  const [target, setTarget] = useState({ x: 0, y: 0 });
  const settleMs = timing?.settle ?? 0;
  const endMs = timing?.end ?? 0;

  useEffect(() => {
    const settle = window.setTimeout(() => {
      const stage = stageRef.current;
      if (stage) setTarget({ x: stage.offsetWidth / 2 - 22, y: stage.offsetHeight / 2 + 10 });
      setSettled(true);
    }, settleMs);
    const end = window.setTimeout(() => setEnded(true), endMs);
    return () => {
      window.clearTimeout(settle);
      window.clearTimeout(end);
    };
  }, [settleMs, endMs]);

  if (!discovery || !timing) return <SlotFind dig={dig} />;
  const { id, name, line } = discovery;
  const color = glowOf(discovery.color);
  const reveal = timing.reveal / 1000;
  const gem = dig.find.kind === "specimen";
  const showRow = settled || still;
  const sparks = gem ? 14 : 8;

  return (
    <>
      {showRow && <SlotFind dig={dig} />}
      {!still && !ended && (
        <div ref={stageRef} className="pointer-events-none absolute inset-0" aria-hidden>
          {/* 舞台：石のまわりだけを暗くして、主役を1つに絞る（回答欄の右端の◯は隠さない） */}
          <motion.span
            className="absolute inset-0"
            style={{
              background: "radial-gradient(ellipse 44% 66% at 50% 50%, rgba(18,20,26,0.94) 45%, rgba(18,20,26,0) 100%)",
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: settled ? 0 : 1 }}
            transition={{ duration: settled ? 0.25 : 0.1 }}
          />
          {/* 絵の1マス28pxの4倍。名前の場所を空けて少し上に置く */}
          <div className="absolute left-1/2 top-1/2 -ml-14 -mt-[66px] h-28 w-28">
            {/* 溜めの光：石の色だけが先に見える。開放のあとはすぐ引く */}
            <motion.span
              className="absolute -inset-3 rounded-full"
              style={{ background: `radial-gradient(circle, ${color} 25%, transparent 68%)`, filter: "brightness(1.35)" }}
              initial={{ opacity: 0, scale: 0.3 }}
              animate={{ opacity: [0, 0.95, 0.95, 0.3, 0], scale: [0.3, 0.9, 1, 1.25, 1.3] }}
              transition={{ duration: reveal + 0.6, times: [0, 0.3, reveal / (reveal + 0.6), 0.75, 1], ease: "easeOut" }}
            />
            {/* 開放：細い光条を1度だけ */}
            <motion.svg
              viewBox="0 0 100 100"
              className="absolute -inset-8 h-44 w-44"
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: [0, 1, 0], scale: [0.4, 1, 1.2] }}
              transition={{ duration: 0.45, delay: reveal, times: [0, 0.2, 1], ease: "easeOut" }}
            >
              {range(gem ? 12 : 6).map((i) => (
                <path
                  key={i}
                  d="M50 50L48.4 3H51.6z"
                  fill={i % 2 ? color : "#fff8e0"}
                  transform={`rotate(${i * (gem ? 30 : 60)} 50 50)`}
                />
              ))}
            </motion.svg>
            {/* 石：影がふくらんで震え、弾けて色が付く。行き過ぎてから戻り、最後は札へ飛ぶ */}
            <motion.div
              className="absolute inset-0"
              initial={{ scale: 0.55 }}
              animate={
                settled
                  ? { x: target.x, y: target.y, scale: 0.16 }
                  : { scale: [0.55, 0.8, 0.74, 1.2, 1], x: [0, 0, -2, 0, 0] }
              }
              transition={
                settled
                  ? { duration: 0.3, ease: [0.5, 0, 0.8, 0.6] }
                  : { duration: reveal + 0.3, times: [0, 0.4, reveal / (reveal + 0.3), 0.78, 1], ease: "easeOut" }
              }
            >
              <OreSprite id={id} crisp className="h-full w-full" />
              {/* 影：開放の瞬間に消える */}
              <motion.span
                className="absolute inset-0"
                initial={{ opacity: 1 }}
                animate={{ opacity: 0 }}
                transition={{ duration: 0.01, delay: reveal }}
              >
                <OreSprite id={id} crisp silhouette className="h-full w-full" />
              </motion.span>
              {/* 石の形のまま白く光り、そのあと光が1筋だけ横切る */}
              <span className="absolute inset-0 overflow-hidden" style={oreSpriteMask(id)}>
                <motion.span
                  className="absolute inset-0 bg-white"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 1, 0] }}
                  transition={{ duration: 0.24, delay: reveal, times: [0, 0.1, 1] }}
                />
                <motion.span
                  className="absolute -inset-y-4 left-0 w-5 -skew-x-[20deg] bg-white/75"
                  initial={{ x: -50 }}
                  animate={{ x: 150 }}
                  transition={{ duration: 0.4, delay: reveal + 0.38, ease: "easeInOut" }}
                />
              </span>
            </motion.div>
            {/* 弾けた四角い火花（ドット絵に合わせて角のまま） */}
            {range(sparks).map((i) => {
              const a = (i / sparks) * Math.PI * 2 + 0.2;
              const far = 58 + (i % 3) * 16;
              const size = i % 2 ? 4 : 8;
              return (
                <motion.span
                  key={i}
                  className="absolute left-1/2 top-1/2"
                  style={{ width: size, height: size, backgroundColor: i % 3 ? color : "#fff8e0" }}
                  initial={{ opacity: 0, x: 0, y: 0 }}
                  animate={{ opacity: [0, 1, 1, 0], x: Math.cos(a) * far, y: Math.sin(a) * far * 0.85 + 12 }}
                  transition={{ duration: 0.55, delay: reveal, times: [0, 0.03, 0.5, 1], ease: "easeOut" }}
                />
              );
            })}
          </div>
          {/* 名前は石が現れてから。覚えてほしいのでここがいちばん大きい */}
          <motion.span
            className="absolute inset-x-0 bottom-2.5 whitespace-nowrap text-center text-xl leading-none text-white"
            style={{ textShadow: "0 0 4px #12141a, 0 0 4px #12141a, 0 1px 0 #12141a, 0 0 10px #12141a" }}
            initial={{ opacity: 0, y: 8 }}
            animate={settled ? { opacity: 0, y: 0 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.18, delay: settled ? 0 : reveal + 0.14 }}
          >
            {name}
          </motion.span>
        </div>
      )}
      {showRow && (
        <motion.span
          className="pointer-events-none absolute -bottom-1.5 right-2 flex items-center gap-1 whitespace-nowrap rounded bg-[#12141a] pl-1.5 pr-1 text-[11px] leading-4 text-white"
          style={{ boxShadow: `0 0 0 1.5px ${color}` }}
          initial={still ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          aria-live="polite"
        >
          <span className="text-[#ffd54a]">初発見</span>
          {line}
          <motion.span
            className="-my-1 flex"
            initial={still ? false : { opacity: 0, scale: 1 }}
            animate={{ opacity: 1, scale: [1, 1.5, 1] }}
            transition={{ duration: 0.25, delay: still ? 0 : 0.28 }}
          >
            <OreSprite id={id} className="h-5 w-5" />
          </motion.span>
        </motion.span>
      )}
    </>
  );
}
