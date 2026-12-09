"use client";

import Link from "next/link";
import { CostLine, VillageProps, useQuizGame } from "../../contexts/QuizGameContext";
import { OreIcon } from "../../components/game/Mine";

/**
 * 地上の集落（`/village`）。掘った資源鉱石を払って、ツルハシを強くし、施設を建てる
 * （lib/mineEconomy.ts）。出題の流れには属さない独立ページなので、ここへの行き来は
 * 出題中の割り込みにはならない（ヘッダーのアイコンから任意のタイミングで開く）。
 */
export default function VillagePage() {
  const { village } = useQuizGame();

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
        </header>

        <Stock resources={village.resources} />
        <PickaxeCard village={village} />
        <FacilitiesCard village={village} />
        <RefineryCard village={village} />
      </div>
    </div>
  );
}

function Stock({ resources }: { resources: VillageProps["resources"] }) {
  return (
    <div className="prompt-card p-4">
      <h2 className="text-xs text-ink-3">鉱石の在庫</h2>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-3">
        {resources.map((r) => (
          <span key={r.id} className="flex items-center gap-1">
            <OreIcon color={r.color} className="h-3.5 w-3.5" />
            {r.name}
            <span className="tabular-nums text-ink-1">{r.count.toLocaleString()}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** 費用の行。足りない鉱石は持っている数を淡くする */
function Cost({ lines }: { lines: CostLine[] }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-3">
      {lines.map((line) => (
        <span key={line.id} className="flex items-center gap-1 tabular-nums">
          <OreIcon color={line.color} className="h-3 w-3" />
          {line.name}
          <span className={line.have >= line.need ? "text-ink-1" : "text-ink-3"}>
            {line.have.toLocaleString()}
          </span>
          / {line.need.toLocaleString()}
        </span>
      ))}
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
      className="min-h-8 shrink-0 rounded-md bg-accent px-3 py-1.5 text-xs text-accent-ink transition disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-3"
    >
      {label}
    </button>
  );
}

function PickaxeCard({ village }: { village: VillageProps }) {
  const { pickaxe } = village;
  return (
    <div className="prompt-card p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-xs text-ink-3">ツルハシ</h2>
        <span className="text-xs text-ink-2">{pickaxe.current}</span>
      </div>
      <div className="mt-1 text-[11px] text-ink-3">掘れる鉱石：{pickaxe.mineable.join("・")}</div>
      {pickaxe.next ? (
        <div className="mt-3 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-sm text-ink-1">
              {pickaxe.next.name}
              <span className="ml-2 text-[11px] text-ink-3">
                {pickaxe.next.unlocks.join("・")}が掘れるようになる
              </span>
            </div>
            <div
              className="gauge-track mt-1.5 h-1.5 w-full overflow-hidden rounded-full"
              role="progressbar"
              aria-valuenow={Math.floor(pickaxe.next.progress * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${pickaxe.next.progress * 100}%` }}
              />
            </div>
            <div className="mt-1.5">
              <Cost lines={pickaxe.next.cost} />
            </div>
          </div>
          <BuildButton
            label="作る"
            disabled={!village.ready || !pickaxe.next.affordable}
            onClick={village.onUpgradePickaxe}
          />
        </div>
      ) : (
        <div className="mt-2 text-[11px] text-ink-3">最上段のツルハシ。すべての鉱石が掘れる</div>
      )}
    </div>
  );
}

function FacilitiesCard({ village }: { village: VillageProps }) {
  return (
    <div className="prompt-card p-4">
      <h2 className="text-xs text-ink-3">施設</h2>
      <ul className="mt-2 flex flex-col gap-3">
        {village.facilities.map((f) => (
          <li key={f.id} className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm text-ink-1">
                {f.name}
                <span className="ml-2 text-[11px] text-ink-3">{f.feature}が使える</span>
              </div>
              {!f.built && (
                <div className="mt-1">
                  <Cost lines={f.cost} />
                </div>
              )}
            </div>
            {f.built ? (
              <span className="shrink-0 text-xs text-positive">建設済み</span>
            ) : (
              <BuildButton
                label="建てる"
                disabled={!village.ready || !f.affordable}
                onClick={() => village.onBuild(f.id)}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RefineryCard({ village }: { village: VillageProps }) {
  const { refinery } = village;
  return (
    <div className="prompt-card p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-xs text-ink-3">精錬所</h2>
        <span className="tabular-nums text-xs text-ink-2">
          {refinery.level > 0 ? `Lv.${refinery.level}` : "未建設"}
        </span>
      </div>
      <div className="mt-1 text-[11px] text-ink-3">
        正解で掘れる数の下限を上げる（いま {refinery.amountFloor}）
      </div>
      {refinery.cost ? (
        <div className="mt-2 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <Cost lines={refinery.cost} />
          </div>
          <BuildButton
            label={refinery.level > 0 ? "強化する" : "建てる"}
            disabled={!village.ready || !refinery.affordable}
            onClick={village.onUpgradeRefinery}
          />
        </div>
      ) : (
        <div className="mt-2 text-[11px] text-ink-3">これ以上は上げられない</div>
      )}
    </div>
  );
}
