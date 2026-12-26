"use client";

import OreSprite from "../../components/game/OreSprite";
import Link from "next/link";
import PageHeader from "../../components/PageHeader";
import RetentionRing from "../../components/game/RetentionRing";
import DailyGainChart from "../../components/DailyGainChart";
import ActivityCalendar from "../../components/ActivityCalendar";
import PoolStrataMap from "../../components/PoolStrataMap";
import { RETENTION_LEVELS } from "@/lib/retention";
import { ProgressProps, useQuizGame } from "../../contexts/QuizGameContext";
import { STRATA } from "@/lib/mining";
import { formatCompact } from "@/lib/amountFormat";

/**
 * 進捗欄（`/progress`）。
 *
 * 収録語全体の定着レベル内訳をドーナツで、直近14日の定着語数の伸びを
 * 棒グラフで見せる。10問の出題フローには属さない独立ページなので、
 * ここへの行き来は出題中の割り込みにはならない
 * （ヘッダーのアイコンから任意のタイミングで開く）。
 */
export default function ProgressPage() {
  const { progress, unlocked } = useQuizGame();
  const { levelCounts, totalWords, dailyGains, exam, calendar } = progress;

  const totalMastered = levelCounts[5] ?? 0;
  const latestGain = dailyGains[dailyGains.length - 1]?.gain ?? 0;

  return (
    <div className="rock-backdrop min-h-dvh p-3">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 py-3">
        <PageHeader title="進捗" />

        {/* 記録所を建てるまでは学習の進捗を伏せ、図鑑だけを見せる */}
        {!unlocked.progress ? (
          <div className="stone-panel p-4 text-xs text-ink-3">
            集落に記録所を建てると、ここに定着の内訳・毎日の伸び・試験までの見込みが出る。{" "}
            <Link href="/village" className="text-accent underline-offset-2 hover:underline">
              集落へ
            </Link>
          </div>
        ) : (
          <>
        {exam ? <ExamCard exam={exam} /> : (
          <div className="stone-panel p-4 text-xs text-ink-3">
            設定で試験日を入れると、ここに残り日数と到達見込みが出る
          </div>
        )}

        <div className="stone-panel p-4">
          <h2 className="stone-heading">定着レベルの内訳（収録語全体）</h2>
          <div className="mt-3 flex items-center gap-4">
            <RetentionRing levelCounts={levelCounts} poolSize={totalWords} />
            <div className="min-w-0">
              <div className="tabular-nums text-lg text-ink-1">
                {totalMastered.toLocaleString()}
                <span className="ml-1 text-xs text-ink-3">
                  / {totalWords.toLocaleString()} 語が定着（Lv.5）
                </span>
              </div>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1">
            {RETENTION_LEVELS.map(({ level, label, color }) => (
              <div key={level} className="flex items-center gap-1 text-[11px] text-ink-3">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                <span>{label}</span>
                <span className="tabular-nums">{(levelCounts[level] ?? 0).toLocaleString()}語</span>
              </div>
            ))}
          </div>
        </div>

          </>
        )}

        {/* 解放の現在地は記録所を待たずに見せる（図鑑と同じく、どこまで来たかの地図） */}
        <PoolStrataMap map={progress.poolMap} />

        <MineDex mine={progress.mine} />

        {unlocked.progress && (
          <>
        <div className="stone-panel p-4">
          <h2 className="stone-heading">学習カレンダー（直近8週）</h2>
          <div className="mt-3">
            <ActivityCalendar weeks={calendar} />
          </div>
        </div>

        <div className="stone-panel p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="stone-heading">毎日の伸び率（直近14日）</h2>
            <span
              className="tabular-nums text-xs"
              style={{
                color:
                  latestGain > 0
                    ? "var(--positive)"
                    : latestGain < 0
                      ? "var(--negative)"
                      : "var(--ink-3)",
              }}
            >
              今日 {latestGain > 0 ? `+${latestGain}` : latestGain} 語
            </span>
          </div>
          <div className="mt-3">
            <DailyGainChart points={dailyGains} />
          </div>
        </div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * 宝石図鑑。地層ごとに並べ、持っている標本は絵と名前、持っていない標本は
 * 影と「？」で伏せる。岩盤が割れていない地層（定着語数が足りない）は鍵付きで見せる。
 * 資源鉱石は在庫の数だけ（使い道は保留中）。
 */
function MineDex({ mine }: { mine: ProgressProps["mine"] }) {
  return (
    <div className="stone-panel p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="stone-heading">宝石図鑑</h2>
        <span className="tabular-nums text-xs text-ink-3">
          地下 {mine.depth}m · {mine.collected} / {mine.specimens.length} 種
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-3">
        {mine.resources.map((r) => (
          <span key={r.id} className="flex items-center gap-1">
            <OreSprite id={r.id} />
            {r.name}
            <span className="text-accent" aria-label={`レア度 ${r.rarity}`}>
              {"★".repeat(r.rarity)}
            </span>
            <span className="tabular-nums text-ink-2">{formatCompact(r.count)}</span>
          </span>
        ))}
        <span className="tabular-nums">価値 {formatCompact(mine.resourceValue)}</span>
      </div>
      <div className="mt-3 space-y-3">
        {STRATA.map((stratum, depth) => {
          const items = mine.specimens.filter((x) => x.specimen.stratum === depth);
          const unlocked = items[0]?.unlocked ?? false;
          return (
            <div key={stratum.name}>
              <div className="text-[11px] text-ink-3">
                {stratum.name}
                {!unlocked && ` · 定着 ${stratum.retainedRequired} 語で岩盤が割れる`}
              </div>
              <div className="mt-1 grid grid-cols-5 gap-1.5">
                {items.map(({ specimen, count }) => (
                  <div
                    key={specimen.id}
                    className={`flex flex-col items-center rounded-md bg-surface-2 px-0.5 py-1.5 ${
                      unlocked ? "" : "opacity-40"
                    }`}
                    title={count > 0 ? `${specimen.formula}・硬度 ${specimen.hardness}` : undefined}
                  >
                    {/* まだの宝石は影だけ見せる（形が手がかりになる） */}
                    <OreSprite
                      id={specimen.id}
                      crisp
                      silhouette={count === 0}
                      className={`h-14 w-14 ${count > 0 ? "" : "opacity-25"}`}
                    />
                    <span className="mt-1 w-full break-all text-center text-[10px] leading-tight tracking-normal text-ink-2">
                      {count > 0 ? specimen.name : "？"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** "M/D"。基準日と年が違うときだけ年も付ける（到達見込みが翌年以降になる場合） */
function formatDate(key: string, refKey: string = key): string {
  const [y, m, d] = key.split("-").map(Number);
  return y === Number(refKey.slice(0, 4)) ? `${m}/${d}` : `${y}/${m}/${d}`;
}

/**
 * 試験日までの距離。「準1級に受かる」という遠い目標を、残り日数と
 * 1日あたりの語数という手元の数字に変換して見せる。
 * 目標は「収録語をすべて定着させる」。合格ラインを推測で作らない。
 */
function ExamCard({ exam }: { exam: NonNullable<ProgressProps["exam"]> }) {
  const { daysLeft, remaining, requiredPerDay, pacePerDay, projectedDate, onTrack } = exam;
  return (
    <div className="stone-panel p-4">
      <h2 className="stone-heading">試験まで（{formatDate(exam.examDate)}）</h2>
      <div className="mt-2 tabular-nums text-lg text-ink-1">
        {daysLeft > 0 ? (
          <>
            あと {daysLeft}
            <span className="ml-1 text-xs text-ink-3">日</span>
          </>
        ) : daysLeft === 0 ? (
          "今日が試験日"
        ) : (
          <span className="text-sm text-ink-2">試験日を過ぎている。設定で次の試験日を入れられる</span>
        )}
      </div>
      {daysLeft >= 0 && (
        <div className="mt-2 space-y-1 text-xs tabular-nums text-ink-2">
          <div>
            未定着 {remaining.toLocaleString()} 語
            {requiredPerDay !== null && remaining > 0 && (
              <span className="text-ink-3"> · 間に合わせるには 1日 {requiredPerDay} 語</span>
            )}
          </div>
          <div>
            直近のペース 1日 {pacePerDay.toFixed(1)} 語
            {projectedDate && remaining > 0 && (
              <span style={{ color: onTrack ? "var(--positive)" : "var(--ink-3)" }}>
                {" "}· このままなら {formatDate(projectedDate, exam.examDate)} に全語定着
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
