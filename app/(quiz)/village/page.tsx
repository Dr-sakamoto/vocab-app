"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { CostLine, VillageProps, useQuizGame } from "../../contexts/QuizGameContext";
import { OreIcon } from "../../components/game/Mine";
import {
  Building,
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
    <div className="app-shell min-h-dvh p-3">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 py-3">
        <header className="flex items-center gap-3">
          <Link
            href="/"
            aria-label="出題画面へ戻る"
            className="flex h-8 w-8 items-center justify-center rounded-md text-ink-3 transition hover:bg-surface-1 hover:text-ink-2"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </Link>
          <h1 className="text-sm text-ink-1">集落</h1>
          <Stock resources={village.resources} />
        </header>

        <Scene village={village} selected={selected} onSelect={setSelected} />
        <BuildingDetail village={village} kind={selected} />
        <PickaxeRow village={village} />
      </div>
    </div>
  );
}

/** 最初に開いておく建物：建てられるもの → まだのもの → 精錬所 */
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
      name: "精錬所",
      built: village.refinery.level > 0,
      affordable: village.refinery.affordable,
      progress: costProgress(village.refinery.cost),
      level: village.refinery.level,
    },
  ];
}

/**
 * 地上の景色。空と草地の上に建物が4つ並ぶ。押すと下に詳しく出る。
 * 建てられる建物には上に「！」が跳ねる。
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
  const spots = spotsOf(village);
  return (
    <div className="mine-surface relative overflow-hidden rounded-lg">
      {/* 雲 */}
      <span
        className="absolute left-[12%] top-3 h-4 w-14 rounded-full"
        style={{ backgroundColor: "var(--mine-cloud)" }}
      />
      <span
        className="absolute left-[64%] top-6 h-3 w-10 rounded-full"
        style={{ backgroundColor: "var(--mine-cloud)" }}
      />
      {/* 草地 */}
      <div className="mine-ground absolute inset-x-0 bottom-0 h-9" style={{ backgroundColor: "var(--mine-dirt)" }}>
        <div className="mine-grass-strip absolute inset-x-0 top-0 h-2" />
      </div>
      <div className="relative grid grid-cols-4 gap-1 px-1 pt-8 pb-2">
        {spots.map((spot) => {
          const active = spot.kind === selected;
          return (
            <button
              key={spot.kind}
              type="button"
              onClick={() => onSelect(spot.kind)}
              aria-pressed={active}
              aria-label={`${spot.name}${spot.built ? "（建設済み）" : ""}`}
              className={`relative flex flex-col items-center rounded-md pt-1 transition ${
                active ? "bg-surface-1/60 ring-2 ring-accent" : ""
              }`}
            >
              {!spot.built && spot.affordable && (
                <motion.span
                  className="absolute -top-5 rounded-full bg-accent px-1.5 text-xs text-accent-ink"
                  animate={{ y: [0, -4, 0] }}
                  transition={{ duration: 0.9, repeat: Infinity }}
                  aria-hidden
                >
                  !
                </motion.span>
              )}
              {spot.kind === "refinery" && spot.level > 0 && (
                <span className="absolute right-1 top-0 rounded bg-surface-1 px-1 text-[10px] tabular-nums text-ink-2">
                  Lv{spot.level}
                </span>
              )}
              <Building
                kind={spot.kind}
                built={spot.built}
                affordable={spot.affordable}
                level={spot.level}
                className="h-16 w-16 sm:h-20 sm:w-20"
              />
              {/* 建つまでの貯まり具合 */}
              <span className="mt-0.5 h-1.5 w-12 overflow-hidden rounded-full bg-surface-1">
                <span
                  className={`block h-full rounded-full ${spot.built ? "bg-positive" : "bg-accent"}`}
                  style={{ width: `${(spot.built && spot.kind !== "refinery" ? 1 : spot.progress) * 100}%` }}
                />
              </span>
            </button>
          );
        })}
      </div>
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
  const name = isRefinery ? "精錬所" : (facility?.name ?? "");

  return (
    <motion.div
      key={kind}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="prompt-card flex gap-3 p-3"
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
                下限 {village.refinery.amountFloor}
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
    <div className="prompt-card p-3">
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
