"use client";

export type StudyMode = "test" | "flash" | "mistakeFlash";

/** 施設を建てるまで使えないモードと、要る施設の名前 */
export type LockedModes = Partial<Record<StudyMode, string>>;

interface ModeTabsProps {
  mode: StudyMode;
  onChange: (mode: StudyMode) => void;
  /**
   * 施設を建てるまで使えないモード。鍵を付けて見せ、押すと地上の集落へ案内する
   * （onChange 側が `/village` へ送る）
   */
  locked?: LockedModes;
}

const TABS: { mode: StudyMode; label: string }[] = [
  { mode: "test", label: "テスト" },
  { mode: "flash", label: "新規フラッシュ" },
  { mode: "mistakeFlash", label: "苦手フラッシュ" },
];

/** 鍵のアイコン（まだ建てていない施設の機能） */
function LockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="mr-1 inline-block h-3 w-3 align-[-1px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

/**
 * テスト／新規フラッシュ／苦手フラッシュの切り替え。
 * 問題ごとではなくセッション開始時に1回選ぶだけなので、コアループへの
 * 割り込みにはならない。
 */
export default function ModeTabs({ mode, onChange, locked = {} }: ModeTabsProps) {
  return (
    <div className="flex shrink-0 gap-0.5 rounded-full border border-line bg-surface-1 p-0.5 text-xs">
      {TABS.map((tab) => {
        const facility = locked[tab.mode];
        return (
          <button
            key={tab.mode}
            type="button"
            onClick={() => onChange(tab.mode)}
            aria-pressed={mode === tab.mode}
            title={facility ? `${facility}を建てると使える` : undefined}
            className={`min-h-8 rounded-full px-3 py-1.5 transition ${
              mode === tab.mode ? "bg-line text-ink-1" : "text-ink-3 hover:text-ink-2"
            } ${facility ? "opacity-60" : ""}`}
          >
            {facility && <LockIcon />}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
