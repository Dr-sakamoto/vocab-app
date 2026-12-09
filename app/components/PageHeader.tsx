import Link from "next/link";

/**
 * 周辺画面（集落・進捗）の見出し。坑口の梁（`.timber-beam`）に
 * 戻るボタン・画面名・右側の中身（在庫など）を載せる。
 * 出題画面では使わない（出題画面の見た目は変えない）。
 */
export default function PageHeader({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="timber-beam flex items-center gap-2 py-1.5 pl-5 pr-5">
      <Link
        href="/"
        aria-label="出題画面へ戻る"
        className="timber-btn flex h-8 w-8 items-center justify-center"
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
      <PickaxeMark className="h-4 w-4 shrink-0 opacity-80" />
      <h1 className="shrink-0 whitespace-nowrap text-sm tracking-wide">{title}</h1>
      {children}
    </header>
  );
}

/** ツルハシの小さな印（見出し・アプリのアイコンと同じ形） */
export function PickaxeMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M4.5 19.5L15 9" stroke="#c9a06a" strokeWidth="2.6" strokeLinecap="round" />
      <path
        d="M7.5 4.5Q18 6 19.5 16.5"
        fill="none"
        stroke="#d8dde3"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
