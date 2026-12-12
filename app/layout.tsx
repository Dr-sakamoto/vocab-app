import type { Metadata, Viewport } from "next";
import { DotGothic16 } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import RegisterServiceWorker from "./components/RegisterServiceWorker";
import TimeOfDaySky from "./components/TimeOfDaySky";
import { TIME_OF_DAY_INIT_SCRIPT } from "@/lib/timeOfDay";

// 英字・数字・記号は自作のドット書体（scripts/gen-pixel-font.py で 1 ドットずつ描いて生成）。
// 坑道・スプライトと同じ格子に乗る字で、出題語・採掘の数字・UI の英数字をすべて受け持つ。
// ASCII の 95 字しか持たないので、日本語は下の DotGothic16 へ 1 字ずつ回る。
// 1em＝10 ドットの格子なので、10px の倍数（20px・30px）で組むとドットが画素にちょうど乗る。
const vocabMinePixel = localFont({
  src: "./fonts/vocabmine-pixel.woff2",
  weight: "400",
  variable: "--font-pixel",
  display: "swap",
  // ドット書体の字幅に合わせて代替書体を伸縮させると、読み込み前後でかえって字面がずれる
  adjustFontFallback: false,
});

// 日本語のドット書体。自作の英数字と同じドット絵の字面で和文をそろえる。
// 1 ウェイト（400）だけ。強弱は太さではなく文字色（--ink-1/2/3）とサイズで付ける方針のまま。
// preload は latin だけ。和文は unicode-range で分かれた分だけ、使う字の分を取りに行く。
const dotGothic = DotGothic16({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-dot",
  display: "swap",
});

export const metadata: Metadata = {
  title: "VocabMine ― 英単語を掘り当てる記述式学習",
  description:
    "英単語の日本語訳を記述式で入力し、表記ゆれはAIが判定する英単語学習アプリ「VocabMine（ボキャマイン）」。正解するたびに坑道を掘り進め、鉱石を集める",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "VocabMine",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // アプリの地の色（--surface-0）と揃える。OS のテーマに合わせて切り替わる。ブラウザのUIとアプリの間に
  // 色の段差ができると、そのつど視線が境界に引かれる。
  // ライト/ダークそれぞれの --surface-0。
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3ecdd" },
    { media: "(prefers-color-scheme: dark)", color: "#16120e" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ja"
      className={`h-full antialiased ${vocabMinePixel.variable} ${dotGothic.variable}`}
      // 時間帯（data-time-of-day）は描画前のインライン script が載せるので、サーバーの HTML とずれてよい
      suppressHydrationWarning
    >
      <head>
        {/* 空の色を時間帯（早朝・朝・昼・夕方・晩）に合わせる。描画前に載せて、既定の空が一瞬見えるのを防ぐ */}
        <script dangerouslySetInnerHTML={{ __html: TIME_OF_DAY_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh flex flex-col safe-area">
        {/*
          クイズの状態を持つ Provider はここではなく app/(quiz)/layout.tsx に
          置いている。規約・プライバシーなどクイズの状態を要らない画面まで
          出題プールの読み込みとクラウド同期を走らせないため。
        */}
        {children}
        <RegisterServiceWorker />
        <TimeOfDaySky />
      </body>
    </html>
  );
}
