/**
 * 炭鉱夫が掘るドット絵（public/sprites/miner-dig.png）のコマ割り。
 * 絵は scripts/miner-sprites.py が描く。横がコマ、縦がツルハシの段（石・鉄・鋼・金剛）。
 */

/** 1コマの大きさ（ドット） */
export const MINER_CELL = { w: 26, h: 48 };
/** コマの上端から足の裏（地面の上端）まで（ドット）。下の余りは地面に食い込む先のぶん */
export const MINER_FEET = 44;
/** ツルハシの段の数 */
export const MINER_LEVELS = 4;

/** 1振りのコマ。0 は構え（止まっているときの絵）。head は構えからの頭のずれ（ドット） */
export const MINER_FRAMES: { name: string; ms: number; head: [number, number] }[] = [
  { name: "ready", ms: 0, head: [0, 0] },
  { name: "raise", ms: 80, head: [0, 1] },
  { name: "swing", ms: 40, head: [1, 0] },
  { name: "hit", ms: 90, head: [2, 3] },
  { name: "stuck", ms: 110, head: [2, 2] },
  { name: "pull", ms: 90, head: [1, 1] },
];

/** 1振りの長さ（ミリ秒） */
export const SWING_MS = MINER_FRAMES.reduce((sum, f) => sum + f.ms, 0);

/** 振り始めから先が岩に当たるまで（ミリ秒）。カツンの音はこの瞬間に鳴らす */
export const SWING_IMPACT_MS = MINER_FRAMES.slice(
  0,
  MINER_FRAMES.findIndex((f) => f.name === "hit"),
).reduce((sum, f) => sum + f.ms, 0);

/** 1振りのコマが切り替わる時刻（0〜1）。最後は構え（コマ0）に戻る */
export function swingTimeline(): { frame: number; offset: number }[] {
  let at = 0;
  const steps = MINER_FRAMES.slice(1).map((f, i) => {
    const step = { frame: i + 1, offset: at / SWING_MS };
    at += f.ms;
    return step;
  });
  return [...steps, { frame: 0, offset: 1 }];
}
