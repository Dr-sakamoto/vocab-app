import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VocabMine ― 英単語を掘り当てる記述式学習",
    short_name: "VocabMine",
    description:
      "英単語の日本語訳を記述式で入力し、表記ゆれはAIが判定する英単語学習アプリ。正解するたびに坑道を掘り進め、鉱石を集める",
    start_url: "/",
    display: "standalone",
    background_color: "#16120e",
    theme_color: "#6b4423",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
