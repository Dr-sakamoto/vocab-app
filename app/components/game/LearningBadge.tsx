"use client";

import { motion } from "framer-motion";
import RetentionRing from "./RetentionRing";
import { evaluateUnlockGate, unlockProgress } from "@/lib/unlockGate";
import { schemeColor } from "@/lib/schemeColor";
import { PoolTier } from "@/lib/types";

export interface LearningBadgeProps {
  /** 出題プールのうち定着済み（isRetained）の語数。「定着！」の札・岩盤と同じ定義 */
  retained: number;
  /** 出題プールの語を定着レベルごとに数えたもの（添字＝level）。ドーナツと解放の判定に使う */
  levelCounts: number[];
  /** 出題プールの語数 */
  poolSize: number;
  /** 収録語の総数。プールがここまで届いたら、もう解放するものが無い */
  totalWords: number;
  /** いまの解放段階（Stage 1〜10） */
  tier: PoolTier;
}

/**
 * 出題中に出す「学習の進み具合」の札。石板の列の上の帯（坑道の札と同じ列）に置く。
 *
 * 結果発表を出さなくなってから、画面に見えていたのは採掘の数字ばかりで、
 * 覚えた量が見えなかった。そこで次の2つを常に出す：
 *   - 定着ドーナツ（出題プールの定着レベル内訳）と、定着した語数
 *   - 解放のどこにいるか（Stage・プールの語数・次の解放までのバー）
 * 統計は10問の締めで畳み込むので、数が変わるのも締めのとき。増えたらポンと跳ねる。
 * 押すものは無く、回答中も隠さない（見るだけで入力は止めない）。
 */
export default function LearningBadge({
  retained,
  levelCounts,
  poolSize,
  totalWords,
  tier,
}: LearningBadgeProps) {
  const gate = evaluateUnlockGate(levelCounts);
  const allUnlocked = poolSize >= totalWords;
  const next = allUnlocked ? 1 : unlockProgress(gate);
  const nextLabel = allUnlocked ? "全語解放済み" : `次の解放まで ${Math.floor(next * 100)}%`;

  return (
    <div
      className="flex items-center gap-1.5 rounded-md bg-surface-1 py-0.5 pr-2 pl-1 text-[11px] leading-tight text-ink-3"
      role="group"
      aria-label={`定着 ${retained} 語。${tier.label}、出題プール ${poolSize} / ${totalWords} 語。${nextLabel}`}
    >
      <RetentionRing levelCounts={levelCounts} poolSize={poolSize} compact />
      <div className="flex min-w-0 flex-col gap-0.5" aria-hidden>
        <div className="flex items-baseline gap-1 whitespace-nowrap">
          <span>定着</span>
          <motion.span
            key={retained}
            initial={{ scale: 1.35 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 18 }}
            className="inline-block origin-bottom tabular-nums text-sm text-ink-1"
          >
            {retained.toLocaleString()}
          </motion.span>
          <span>語</span>
        </div>
        <div className="flex items-center gap-1 whitespace-nowrap" title={nextLabel}>
          <span className="tabular-nums" style={{ color: schemeColor(tier) }}>
            {tier.label}
          </span>
          {/* 次の解放までの進み。解放の2条件のうち足りないほうで止まる（unlockProgress） */}
          <span className="gauge-track h-1 w-8 overflow-hidden rounded-full">
            <span
              className="block h-full rounded-full transition-[width] duration-500"
              style={{ width: `${next * 100}%`, backgroundColor: schemeColor(tier) }}
            />
          </span>
          <span className="tabular-nums">{poolSize.toLocaleString()}語</span>
        </div>
      </div>
    </div>
  );
}
