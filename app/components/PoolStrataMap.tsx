"use client";

import { PoolMap, PoolStratum } from "@/lib/poolMap";
import { schemeColor } from "@/lib/schemeColor";

/** 層の高さ。語数の平方根に比例させ、10語の層も600語の層も読める高さに収める */
function stratumHeight(size: number): number {
  return Math.round(14 + Math.sqrt(size) * 1.2);
}

const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

/**
 * 出題プールの地層図。収録語全体を解放の段階（Stage 1〜10）ごとの地層にして上から積み、
 * それぞれの層で定着・学習中・未出題・未解放がどれだけあるかを横の塗りで見せる。
 * 解放の先端がある層に「今ここ」を立てる（全体像の中の現在地）。
 *
 * 塗りは左から 定着（濃）→ 学習中（中）→ 未出題（薄）→ 未解放（岩）。
 * 色だけに意味を乗せないよう、層ごとに「定着 N / 語数」を文字でも出す。
 */
export default function PoolStrataMap({ map }: { map: PoolMap }) {
  const { strata, unlocked, totalWords } = map;
  return (
    <div className="stone-panel p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="stone-heading">出題プールの地層</h2>
        <span className="tabular-nums text-xs text-ink-3">
          解放 {unlocked.toLocaleString()} / {totalWords.toLocaleString()} 語
        </span>
      </div>
      <div className="mt-3">
        <div className="mine-grass-strip h-1.5 rounded-t-sm" aria-hidden />
        <ol className="flex flex-col gap-px">
          {strata.map((stratum) => (
            <StratumRow key={stratum.tier.label} stratum={stratum} unlocked={unlocked} />
          ))}
        </ol>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-3">
        {[
          { label: "定着", pct: 100 },
          { label: "学習中", pct: 55 },
          { label: "未出題", pct: 30 },
        ].map(({ label, pct }) => (
          <span key={label} className="flex items-center gap-1">
            <span
              className="h-2 w-2 rounded-sm"
              style={{ backgroundColor: tint("var(--ink-2)", pct) }}
            />
            {label}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-surface-2" />
          未解放
        </span>
      </div>
    </div>
  );
}

function StratumRow({ stratum, unlocked }: { stratum: PoolStratum; unlocked: number }) {
  const { tier, size, retained, learning, untouched, locked, current } = stratum;
  const color = schemeColor(tier);
  const ratio = (n: number) => (size > 0 ? (n / size) * 100 : 0);
  const lit = ratio(retained + learning + untouched);
  const allLocked = locked === size;

  return (
    <li
      className="grid grid-cols-[4rem_1fr_3.5rem] items-center gap-2"
      aria-label={`${tier.label}：${size}語中、定着${retained}・学習中${learning}・未出題${untouched}・未解放${locked}${current ? "。今ここ" : ""}`}
    >
      <span
        className={`tabular-nums text-[11px] ${allLocked ? "opacity-50" : ""}`}
        style={{ color }}
      >
        {tier.label}
      </span>
      <div
        className="relative flex overflow-hidden bg-surface-2"
        style={{ height: stratumHeight(size) }}
        aria-hidden
      >
        <span style={{ width: `${ratio(retained)}%`, backgroundColor: color }} />
        <span style={{ width: `${ratio(learning)}%`, backgroundColor: tint(color, 55) }} />
        <span style={{ width: `${ratio(untouched)}%`, backgroundColor: tint(color, 30) }} />
        {current && (
          /* 解放の先端。ここより右がまだ岩盤の下 */
          <span
            className="absolute inset-y-0 w-0.5 bg-ink-1"
            style={{ left: `calc(${lit}% - 1px)` }}
          />
        )}
        <span className="absolute inset-0 flex items-center justify-end px-1.5 tabular-nums text-[10px] text-ink-2">
          {allLocked ? `${size.toLocaleString()} 語` : `定着 ${retained} / ${size.toLocaleString()}`}
        </span>
      </div>
      <span className="text-[11px] whitespace-nowrap text-ink-1">
        {current && (
          <>
            ◀ 今ここ
            <span className="block tabular-nums text-[10px] text-ink-3">
              {unlocked.toLocaleString()}語目
            </span>
          </>
        )}
      </span>
    </li>
  );
}
