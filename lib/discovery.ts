/**
 * 初発見の演出（初めて手に入れた鉱石・宝石だけ）。1つずつ別の絵・ひとこと・音にする。
 *
 * 毎問の当たりの演出（格・配当の段）とは別で、その種類につき一生に1度だけ出る。
 * 絵は石板の中で一度流れて消え、ひとことの札だけが石板の下の縁に残る
 * （app/components/game/FirstFind.tsx）。押すものも待ちも無く、石板の高さも変えない。
 * ひとことは名前を覚えるきっかけになるよう、名の由来か、その石だけの性質にする。
 */
import { RESOURCE_ORES, SPECIMENS, type Find } from "./mining";

/** 絵の種類。色（石の色）と組み合わせて1つずつ別の見え方にする */
export type DiscoveryMotif =
  | "ember" | "spark" | "flame" | "wave" | "ripple" | "star" | "eye" | "shift" | "play"
  | "petal" | "sun" | "moon" | "prism" | "band" | "night" | "bolt";

export interface Discovery {
  motif: DiscoveryMotif;
  /** 石板の下の縁に出すひとこと（1行に収まる長さ） */
  line: string;
}

export const DISCOVERIES: Record<string, Discovery> = {
  coal: { motif: "ember", line: "太古の森が石になった" },
  iron: { motif: "spark", line: "打てば火花、道具の始まり" },
  copper: { motif: "band", line: "人類が使った最古級の金属" },
  silver: { motif: "moon", line: "いちばん電気を通す金属" },
  gold: { motif: "sun", line: "けっしてさびない輝き" },

  "gem-crystal": { motif: "prism", line: "氷の化石と信じられた石" },
  "gem-amethyst": { motif: "ripple", line: "酔いを防ぐと信じられた紫" },
  "gem-citrine": { motif: "sun", line: "名の由来はレモンの仲間" },
  "gem-rose-quartz": { motif: "petal", line: "バラ色をした水晶" },
  "gem-onyx": { motif: "band", line: "名はギリシャ語の「爪」" },
  "gem-tigers-eye": { motif: "eye", line: "光の筋が虎の目になる" },
  "gem-agate": { motif: "band", line: "縞が年輪のように重なる" },
  "gem-jasper": { motif: "ember", line: "名は「まだらの石」から" },
  "gem-carnelian": { motif: "flame", line: "古代の印章に彫られた石" },
  "gem-garnet": { motif: "spark", line: "名はザクロの実から" },

  "gem-fluorite": { motif: "shift", line: "紫外線で光るものがある" },
  "gem-lapis-lazuli": { motif: "night", line: "金の粒が散る夜空の青" },
  "gem-turquoise": { motif: "ripple", line: "名は「トルコの石」" },
  "gem-moonstone": { motif: "moon", line: "月明かりが表面を泳ぐ" },
  "gem-malachite": { motif: "band", line: "孔雀の羽のような縞" },
  "gem-peridot": { motif: "spark", line: "隕石からも見つかる緑" },
  "gem-amber": { motif: "ember", line: "樹脂が長い時をかけて石に" },
  "gem-pearl": { motif: "ripple", line: "貝が育てる宝石" },
  "gem-labradorite": { motif: "shift", line: "角度を変えると青く光る" },
  "gem-tourmaline": { motif: "bolt", line: "温めると電気を帯びる" },

  "gem-ruby": { motif: "flame", line: "赤いコランダムだけの名" },
  "gem-sapphire": { motif: "night", line: "実はルビーと同じ鉱物" },
  "gem-aquamarine": { motif: "wave", line: "名は「海の水」" },
  "gem-sunstone": { motif: "sun", line: "中の粒が陽のようにきらめく" },
  "gem-inca-rose": { motif: "petal", line: "アルゼンチンの国の石" },
  "gem-apatite": { motif: "wave", line: "歯をつくる成分の仲間" },
  "gem-zircon": { motif: "prism", line: "44億年前の粒が残る" },
  "gem-topaz": { motif: "sun", line: "硬いのに一方向へ割れる" },
  "gem-iolite": { motif: "shift", line: "見る向きで色が変わる" },
  "gem-azurite": { motif: "wave", line: "古い絵の青になった石" },

  "gem-emerald": { motif: "prism", line: "クレオパトラが愛した緑" },
  "gem-opal": { motif: "play", line: "虹のかけらを抱く石" },
  "gem-tanzanite": { motif: "night", line: "産地はタンザニアだけ" },
  "gem-spinel": { motif: "flame", line: "長くルビーと間違われた" },
  "gem-morganite": { motif: "petal", line: "銀行家モルガンにちなむ" },
  "gem-kunzite": { motif: "petal", line: "宝石学者クンツにちなむ" },
  "gem-cats-eye": { motif: "eye", line: "光の筋が猫の目になる" },
  "gem-jade": { motif: "ripple", line: "日本を代表する石" },
  "gem-heliodor": { motif: "sun", line: "名は「太陽の贈り物」" },
  "gem-sphene": { motif: "prism", line: "ダイヤより強く虹を散らす" },

  "gem-diamond": { motif: "prism", line: "いちばん硬い宝石" },
  "gem-alexandrite": { motif: "shift", line: "昼は緑、灯りの下で赤" },
  "gem-paraiba": { motif: "bolt", line: "銅が生むネオンの青" },
  "gem-black-opal": { motif: "play", line: "闇の上で踊る虹" },
  "gem-pink-diamond": { motif: "petal", line: "色は結晶のゆがみから" },
  "gem-blue-diamond": { motif: "wave", line: "青はわずかなホウ素から" },
  "gem-star-ruby": { motif: "star", line: "六本の光が走る赤" },
  "gem-star-sapphire": { motif: "star", line: "六本の光が走る青" },
  "gem-padparadscha": { motif: "petal", line: "名は「蓮の花」" },
  "gem-red-beryl": { motif: "flame", line: "ほぼ米ユタ州だけの赤" },
};

export function findId(find: Find): string {
  return find.kind === "resource" ? find.ore.id : find.specimen.id;
}

/** 初めて手に入れたものの演出。2個目以降は null */
export function discoveryOf(find: Find): (Discovery & { color: string }) | null {
  if (!find.isNew) return null;
  const discovery = DISCOVERIES[findId(find)];
  if (!discovery) return null;
  return { ...discovery, color: find.kind === "resource" ? find.ore.color : find.specimen.color };
}

const ALL_IDS = [...RESOURCE_ORES.map((ore) => ore.id), ...SPECIMENS.map((sp) => sp.id)];

/** 初発見の節（五音音階の段 0〜7 を4つ）。1つずつ違う節になる */
export function discoveryMelody(id: string): number[] {
  const n = Math.max(0, ALL_IDS.indexOf(id));
  // 3つの段で種類を区別し（8進の各桁）、最後は必ず高い段で解決する
  const mixed = (n * 37 + 11) % 512;
  return [mixed & 7, (mixed >> 3) & 7, (mixed >> 6) & 7, 7];
}
