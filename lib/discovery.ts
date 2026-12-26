/**
 * 初発見の演出（初めて手に入れた鉱石・宝石だけ。その種類につき一生に1度）。
 * 流れはどの石も同じ「溜め → 開放 → 見せ場 → 収まる」の4拍（app/components/game/FirstFind.tsx）。
 * 石ごとの違いは演出ではなくドット絵（lib/oreSprites.ts）と名前・ひとこと・4粒の節で見せる：
 * - 溜め：黒い影が石の色の光を背負ってふくらむ（色と形が先、正体はあと）
 * - 開放：白く弾けてドット絵が現れる。いちばん明るいのはこの一瞬だけ
 * - 見せ場：名前を大きく出す
 * - 収まる：石が石板の下の縁の札へ小さく飛び、いつもの当たりの行が出る
 * ひとことは名前を覚えるきっかけになるよう、名の由来か、その石だけの性質にする。
 */
import { RESOURCE_ORES, SPECIMENS, type Find } from "./mining";

export interface Discovery {
  /** 石板の下の縁に出すひとこと（1行に収まる長さ） */
  line: string;
}

export const DISCOVERIES: Record<string, Discovery> = {
  coal: { line: "太古の森が石になった" },
  iron: { line: "打てば火花、道具の始まり" },
  copper: { line: "人類が使った最古級の金属" },
  silver: { line: "いちばん電気を通す金属" },
  gold: { line: "けっしてさびない輝き" },

  "gem-crystal": { line: "氷の化石と信じられた石" },
  "gem-amethyst": { line: "酔いを防ぐと信じられた紫" },
  "gem-citrine": { line: "名の由来はレモンの仲間" },
  "gem-rose-quartz": { line: "バラ色をした水晶" },
  "gem-onyx": { line: "名はギリシャ語の「爪」" },
  "gem-tigers-eye": { line: "光の筋が虎の目になる" },
  "gem-agate": { line: "縞が年輪のように重なる" },
  "gem-jasper": { line: "名は「まだらの石」から" },
  "gem-carnelian": { line: "古代の印章に彫られた石" },
  "gem-garnet": { line: "名はザクロの実から" },

  "gem-fluorite": { line: "紫外線で光るものがある" },
  "gem-lapis-lazuli": { line: "金の粒が散る夜空の青" },
  "gem-turquoise": { line: "名は「トルコの石」" },
  "gem-moonstone": { line: "月明かりが表面を泳ぐ" },
  "gem-malachite": { line: "孔雀の羽のような縞" },
  "gem-peridot": { line: "隕石からも見つかる緑" },
  "gem-amber": { line: "樹脂が長い時をかけて石に" },
  "gem-pearl": { line: "貝が育てる宝石" },
  "gem-labradorite": { line: "角度を変えると青く光る" },
  "gem-tourmaline": { line: "温めると電気を帯びる" },

  "gem-ruby": { line: "赤いコランダムだけの名" },
  "gem-sapphire": { line: "実はルビーと同じ鉱物" },
  "gem-aquamarine": { line: "名は「海の水」" },
  "gem-sunstone": { line: "中の粒が陽のようにきらめく" },
  "gem-inca-rose": { line: "アルゼンチンの国の石" },
  "gem-apatite": { line: "歯をつくる成分の仲間" },
  "gem-zircon": { line: "44億年前の粒が残る" },
  "gem-topaz": { line: "硬いのに一方向へ割れる" },
  "gem-iolite": { line: "見る向きで色が変わる" },
  "gem-azurite": { line: "古い絵の青になった石" },

  "gem-emerald": { line: "クレオパトラが愛した緑" },
  "gem-opal": { line: "虹のかけらを抱く石" },
  "gem-tanzanite": { line: "産地はタンザニアだけ" },
  "gem-spinel": { line: "長くルビーと間違われた" },
  "gem-morganite": { line: "銀行家モルガンにちなむ" },
  "gem-kunzite": { line: "宝石学者クンツにちなむ" },
  "gem-cats-eye": { line: "光の筋が猫の目になる" },
  "gem-jade": { line: "日本を代表する石" },
  "gem-heliodor": { line: "名は「太陽の贈り物」" },
  "gem-sphene": { line: "ダイヤより強く虹を散らす" },

  "gem-diamond": { line: "いちばん硬い宝石" },
  "gem-alexandrite": { line: "昼は緑、灯りの下で赤" },
  "gem-paraiba": { line: "銅が生むネオンの青" },
  "gem-black-opal": { line: "闇の上で踊る虹" },
  "gem-pink-diamond": { line: "色は結晶のゆがみから" },
  "gem-blue-diamond": { line: "青はわずかなホウ素から" },
  "gem-star-ruby": { line: "六本の光が走る赤" },
  "gem-star-sapphire": { line: "六本の光が走る青" },
  "gem-padparadscha": { line: "名は「蓮の花」" },
  "gem-red-beryl": { line: "ほぼ米ユタ州だけの赤" },
};

export function findId(find: Find): string {
  return find.kind === "resource" ? find.ore.id : find.specimen.id;
}

/** 初めて手に入れたものの演出。2個目以降は null */
export function discoveryOf(find: Find): (Discovery & { id: string; name: string; color: string }) | null {
  if (!find.isNew) return null;
  const discovery = DISCOVERIES[findId(find)];
  if (!discovery) return null;
  const { name, color } = find.kind === "resource" ? find.ore : find.specimen;
  return { ...discovery, id: findId(find), name, color };
}

/** 演出の時刻（採点が返ってからのミリ秒） */
export interface DiscoveryTiming {
  /** 影が弾けて石が現れる */
  reveal: number;
  /** 宝石が札へ収まり、当たりの行が出る */
  settle: number;
  /** 全部消える */
  end: number;
}

/** 宝石は長め（約2秒）、よく出る資源鉱石は短め（約1.3秒）。珍しいものだけ大きく祝う */
export const GEM_TIMING: DiscoveryTiming = { reveal: 480, settle: 1650, end: 2050 };
export const ORE_TIMING: DiscoveryTiming = { reveal: 280, settle: 1000, end: 1300 };

export function discoveryTiming(find: Find): DiscoveryTiming | null {
  if (!find.isNew) return null;
  return find.kind === "specimen" ? GEM_TIMING : ORE_TIMING;
}

const ALL_IDS = [...RESOURCE_ORES.map((ore) => ore.id), ...SPECIMENS.map((sp) => sp.id)];

/** 初発見の節（五音音階の段 0〜7 を4つ）。1つずつ違う節になる */
export function discoveryMelody(id: string): number[] {
  const n = Math.max(0, ALL_IDS.indexOf(id));
  // 3つの段で種類を区別し（8進の各桁）、最後は必ず高い段で解決する
  const mixed = (n * 37 + 11) % 512;
  return [mixed & 7, (mixed >> 3) & 7, (mixed >> 6) & 7, 7];
}
