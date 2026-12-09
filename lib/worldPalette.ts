/**
 * 絵の世界（坑道・空・集落・炭鉱夫・鉱石）の共通パレット。
 *
 * 参考は docs/ART_REFERENCES.md の Pinterest ボード（fantasy-ui・vocabmine の全ピン）。
 * ボードから抜いた色を、明るい段ほど黄み・暗い段ほど青紫に寄せた階調（ランプ）に整えてある。
 * 絵の色はここから選ぶ（tests/worldPalette.test.mjs）。ボタン・文字・石板などの UI の色は
 * app/globals.css のトークンのままで、このパレットには含めない。
 * スプライトエディタも同じ色を使う（sprites.project.json の palette）。
 */
export const WORLD = {
  // 線・いちばん暗い影
  ink: "#17141f",
  inkSoft: "#2b2838",
  // 夜・薄暮の青紫
  dusk1: "#3a365a",
  dusk2: "#5d5b92",
  dusk3: "#8f8cc8",
  dusk4: "#c9c6ee",
  // 空・水
  sky1: "#2f527f",
  sky2: "#5683bd",
  sky3: "#88acde",
  sky4: "#c2d8f0",
  ice1: "#4fa9b8",
  ice2: "#a6e2e8",
  // 草木
  leaf1: "#163f31",
  leaf2: "#2f6b3f",
  leaf3: "#5c9a3a",
  leaf4: "#93bd62",
  leaf5: "#d3df97",
  // 土・木
  earth1: "#22190f",
  earth2: "#3e2b1f",
  earth3: "#6b3f2e",
  earth4: "#8a6a4b",
  earth5: "#b0916c",
  earth6: "#d6cbab",
  // 石
  stone1: "#323439",
  stone2: "#56555a",
  stone3: "#7d8784",
  stone4: "#a7a8ae",
  stone5: "#d2d9d5",
  steel: "#8096ad",
  // 紙・白
  paper1: "#fbf6e1",
  paper2: "#ece8c9",
  white: "#ffffff",
  // 金属・炎
  rust: "#b5603f",
  copper: "#de8a45",
  gold1: "#9c7420",
  gold2: "#d8a73a",
  gold3: "#f0c84b",
  gold4: "#f8e08c",
  // 赤・桃
  red1: "#7e2030",
  red2: "#c8343c",
  red3: "#ee6b6f",
  pink: "#ea9cbd",
  // 肌
  skin1: "#fbe4d6",
  skin2: "#f2c7ae",
  skin3: "#d6967f",
} as const;

export type WorldColor = (typeof WORLD)[keyof typeof WORLD];

/** パレットの全色（スプライトエディタの枠に渡す並び） */
export const WORLD_COLORS: string[] = Object.values(WORLD);
