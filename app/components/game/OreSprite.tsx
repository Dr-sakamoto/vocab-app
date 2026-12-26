import type { CSSProperties } from "react";
import { ORE_SPRITE_COLS, ORE_SPRITE_ROWS, oreSpritePosition } from "@/lib/oreSprites";

const SHEET = "url(/sprites/ores.png)";
const SHEET_SIZE = `${ORE_SPRITE_COLS * 100}% ${ORE_SPRITE_ROWS * 100}%`;

/** ドット絵の形で切り抜く（絵の上に光を走らせるとき用） */
export function oreSpriteMask(id: string): CSSProperties {
  const position = oreSpritePosition(id) ?? undefined;
  return {
    maskImage: SHEET,
    maskSize: SHEET_SIZE,
    maskPosition: position,
    WebkitMaskImage: SHEET,
    WebkitMaskSize: SHEET_SIZE,
    WebkitMaskPosition: position,
  };
}

/**
 * 鉱石・宝石のドット絵（lib/oreSprites.ts）。形が1つずつ違う。
 * 絵の1マスは28px。その整数倍（h-7・h-14・h-28）ならドットをくっきり、それより小さければなめらかに縮める。
 */
export default function OreSprite({
  id,
  crisp = false,
  silhouette = false,
  className = "h-5 w-5",
}: {
  id: string;
  crisp?: boolean;
  /** 黒い影にする（まだ持っていない・まだ正体を見せない） */
  silhouette?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-block shrink-0 bg-no-repeat ${className}`}
      style={{
        backgroundImage: SHEET,
        backgroundSize: SHEET_SIZE,
        backgroundPosition: oreSpritePosition(id) ?? undefined,
        imageRendering: crisp ? "pixelated" : undefined,
        filter: silhouette ? "brightness(0)" : undefined,
      }}
      aria-hidden
    />
  );
}
