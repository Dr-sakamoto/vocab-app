/**
 * 鉱石・宝石のドット絵（public/sprites/ores.png）。28×28（絵は24×24＋余白）を横に11個ずつ、この順に並べた1枚。
 * 絵は scripts/gem-sprites.py が描く（描き直したら実行して png を作り直す）。
 */
export const ORE_SPRITE_IDS = [
  "coal", "iron", "copper", "silver", "gold",
  "gem-crystal", "gem-amethyst", "gem-citrine", "gem-rose-quartz", "gem-onyx",
  "gem-tigers-eye", "gem-agate", "gem-jasper", "gem-carnelian", "gem-garnet",
  "gem-fluorite", "gem-lapis-lazuli", "gem-turquoise", "gem-moonstone", "gem-malachite",
  "gem-peridot", "gem-amber", "gem-pearl", "gem-labradorite", "gem-tourmaline",
  "gem-ruby", "gem-sapphire", "gem-aquamarine", "gem-sunstone", "gem-inca-rose",
  "gem-apatite", "gem-zircon", "gem-topaz", "gem-iolite", "gem-azurite",
  "gem-emerald", "gem-opal", "gem-tanzanite", "gem-spinel", "gem-morganite",
  "gem-kunzite", "gem-cats-eye", "gem-jade", "gem-heliodor", "gem-sphene",
  "gem-diamond", "gem-alexandrite", "gem-paraiba", "gem-black-opal", "gem-pink-diamond",
  "gem-blue-diamond", "gem-star-ruby", "gem-star-sapphire", "gem-padparadscha", "gem-red-beryl",
] as const;

export const ORE_SPRITE_COLS = 11;
export const ORE_SPRITE_ROWS = Math.ceil(ORE_SPRITE_IDS.length / ORE_SPRITE_COLS);

/** 絵の位置（CSS の background-position。％指定なので表示の大きさに依らない）。無ければ null */
export function oreSpritePosition(id: string): string | null {
  const index = (ORE_SPRITE_IDS as readonly string[]).indexOf(id);
  if (index < 0) return null;
  const x = ((index % ORE_SPRITE_COLS) / (ORE_SPRITE_COLS - 1)) * 100;
  const y = (Math.floor(index / ORE_SPRITE_COLS) / (ORE_SPRITE_ROWS - 1)) * 100;
  return `${x}% ${y}%`;
}
