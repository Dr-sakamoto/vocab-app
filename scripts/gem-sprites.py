"""鉱石・宝石のドット絵（24×24）を描いて public/sprites/ores.png に並べる。

使い方: python3 scripts/gem-sprites.py（Pillow が要る）
並びは lib/oreSprites.ts の ORE_SPRITE_IDS と同じ（tests/oreSprites.test.mjs が確かめる）。
色違いで済ませず、1つずつ実物の特徴（結晶の形・縞・名の由来）から形を変える。
輪郭は最後に自動で付けるので、各関数は中身だけを描く。
"""
import colorsys
import math
import re
from pathlib import Path

from PIL import Image, ImageDraw

SIZE = 24
# 1枚の中の1マス。輪郭と、縮めて表示したときに隣の絵がにじまないための余白を足す
CELL = 28
COLS = 11
INK = (24, 22, 32, 255)
ROOT = Path(__file__).resolve().parent.parent


def rgb(h):
    return tuple(int(h[i : i + 2], 16) for i in (1, 3, 5))


def ramp(h):
    """暗い順に5段。暗い側は青紫へ（黄や橙は濁らないよう赤へ）、明るい側は黄へ少し色相を寄せる"""
    r, g, b = (v / 255 for v in rgb(h))
    hue, light, sat = colorsys.rgb_to_hls(r, g, b)
    out = []
    for k in (-0.62, -0.32, 0, 0.42, 0.82):
        l2 = light * (1 + k) if k < 0 else light + (1 - light) * k
        shade = 0 if hue < 0.2 else 0.68
        shift = (shade - hue) * (0.4 if hue < 0.2 else 0.12) * -k if k < 0 else (0.15 - hue) * 0.06 * k
        s2 = min(1, sat * (1.1 if k < 0 else 1))
        out.append(tuple(round(v * 255) for v in colorsys.hls_to_rgb((hue + shift) % 1, l2, s2)) + (255,))
    return out


class Art:
    def __init__(self, color):
        self.im = Image.new("RGBA", (SIZE, SIZE))
        self.d = ImageDraw.Draw(self.im)
        self.t = ramp(color)

    def c(self, tone):
        return self.t[tone] if isinstance(tone, int) else rgb(tone) + (255,)

    def poly(self, tone, *pts):
        self.d.polygon(pts, fill=self.c(tone))
        return self

    def oval(self, tone, x0, y0, x1, y1):
        self.d.ellipse((x0, y0, x1, y1), fill=self.c(tone))
        return self

    def line(self, tone, *pts):
        self.d.line(pts, fill=self.c(tone))
        return self

    def dots(self, tone, *pts):
        for p in pts:
            self.d.point(p, fill=self.c(tone))
        return self

    def inside(self, tone, pts):
        """すでに描いた所の上にだけ点を打つ"""
        for x, y in pts:
            if 0 <= x < SIZE and 0 <= y < SIZE and self.im.getpixel((x, y))[3]:
                self.d.point((x, y), fill=self.c(tone))
        return self

    def glint(self, x, y, big=False):
        r = 2 if big else 1
        for k in range(-r, r + 1):
            self.dots("#ffffff", (x + k, y), (x, y + k))
        return self

    def finish(self):
        src = Image.new("RGBA", (CELL, CELL))
        src.paste(self.im, ((CELL - SIZE) // 2, (CELL - SIZE) // 2))
        out = src.copy()
        for y in range(CELL):
            for x in range(CELL):
                if src.getpixel((x, y))[3]:
                    continue
                if any(
                    0 <= x + i < CELL and 0 <= y + j < CELL and src.getpixel((x + i, y + j))[3]
                    for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1))
                ):
                    out.putpixel((x, y), INK)
        return out


# ── 形の部品 ──


def prism(a, x, w, top, bottom, tip=4):
    """先のとがった六角柱（水晶の形）。左が明るく右が暗い"""
    m = x + w * 2 // 5
    a.poly(3, (x, top + tip), (m, top), (m, bottom), (x, bottom - 1))
    a.poly(2, (m, top), (x + w, top + tip), (x + w, bottom - 1), (m, bottom))
    a.poly(1, (x + w - max(1, w // 4), top + tip - 1), (x + w, top + tip), (x + w, bottom - 1), (x + w - max(1, w // 4), bottom))
    a.line(4, (m, top + 1), (m, bottom - 1))
    return a


def facets(a, pts, k=0.5, cx=11.5, cy=11.5):
    """輪郭と中央の面のあいだを、向きで塗り分ける"""
    inner = [(cx + (x - cx) * k, cy + (y - cy) * k) for x, y in pts]
    for i, p in enumerate(pts):
        q = pts[(i + 1) % len(pts)]
        mx, my = (p[0] + q[0]) / 2 - cx, (p[1] + q[1]) / 2 - cy
        lit = (-mx * 0.6 - my) / max(1, math.hypot(mx, my))
        tone = 3 if lit > 0.55 else 2 if lit > -0.1 else 1 if lit > -0.8 else 0
        a.poly(tone, p, q, inner[(i + 1) % len(pts)], inner[i])
    a.poly(2, *inner)
    n = len(inner)
    a.poly(3, *inner[n // 2 + 1 :], inner[0], (cx, cy)) if n > 4 else None
    return a


def ngon(n, rx, ry=None, turn=0.5, cx=11.5, cy=11.5):
    ry = ry or rx
    return [
        (cx + math.sin((i + turn) / n * math.tau) * rx, cy - math.cos((i + turn) / n * math.tau) * ry) for i in range(n)
    ]


def dome(a, x0=3, y0=3, x1=20, y1=20):
    """丸く磨いた石"""
    a.oval(1, x0, y0, x1, y1).oval(2, x0, y0, x1 - 2, y1 - 2).oval(3, x0 + 2, y0 + 2, x0 + 8, y0 + 6)
    return a.line(4, (x0 + 4, y0 + 3), (x0 + 6, y0 + 3))


def lump(a):
    """角ばったかたまり"""
    a.poly(2, (6, 4), (14, 2), (20, 7), (21, 15), (16, 21), (7, 21), (2, 15), (3, 8))
    a.poly(3, (6, 4), (14, 2), (11, 8), (3, 8)).poly(1, (20, 7), (21, 15), (16, 21), (14, 14))
    return a.poly(0, (16, 21), (7, 21), (10, 17), (15, 16))


STAR = [(0, -7), (0, 7), (-6, -4), (6, 4), (-6, 4), (6, -4)]


def star6(a, cx=11, cy=11):
    for x, y in STAR:
        a.line("#ffffff", (cx, cy), (cx + x, cy + y))
    return a.poly("#ffffff", (cx - 1, cy), (cx, cy - 1), (cx + 1, cy), (cx, cy + 1))


# ── 1つずつの絵 ──
ART = {}


def art(ore_id):
    def add(fn):
        ART[ore_id] = fn
        return fn

    return add


@art("coal")
def _(a):  # 黒くて割れ口が光る、積まれた3つのかたまり
    a.t = ramp("#3d3f4a")
    a.poly(1, (8, 3), (14, 2), (18, 7), (15, 12), (8, 12), (5, 8)).poly(3, (8, 3), (14, 2), (12, 6), (6, 7))
    a.poly(1, (3, 12), (9, 10), (12, 15), (9, 21), (3, 20), (1, 16)).poly(2, (3, 12), (9, 10), (8, 14), (2, 16))
    a.poly(0, (13, 12), (19, 11), (22, 16), (19, 21), (12, 21), (11, 16)).poly(2, (13, 12), (19, 11), (17, 15), (12, 16))
    return a.dots(4, (12, 3), (13, 3), (5, 12), (16, 12), (17, 12))


@art("iron")
def _(a):  # 赤さびのかたまりに、鈍く光る鉄の筋
    lump(a)
    a.poly("#8f949e", (5, 11), (12, 9), (18, 12), (12, 13)).line("#d9dde4", (6, 11), (12, 9), (15, 10))
    a.poly("#6b707b", (8, 17), (13, 15), (15, 18), (10, 19)).line("#c3c8d0", (9, 17), (13, 15))
    return a.dots(0, (5, 15), (17, 8), (18, 16), (8, 6), (12, 6))


@art("copper")
def _(a):  # 枝のように伸びる自然銅と、緑の銅さび
    a.poly(1, (9, 21), (15, 21), (14, 13), (10, 12))
    a.poly(2, (9, 21), (12, 21), (12, 9), (10, 6), (8, 12))
    a.poly(2, (11, 14), (4, 9), (2, 5), (6, 6), (12, 11)).poly(2, (12, 13), (18, 8), (21, 3), (17, 4), (11, 10))
    a.poly(1, (13, 17), (20, 14), (21, 17), (14, 20)).poly(2, (10, 18), (4, 15), (3, 18), (9, 20))
    a.poly(2, (9, 9), (11, 1), (14, 9)).line(4, (11, 3), (10, 12)).line(3, (3, 5), (9, 11)).line(3, (20, 4), (14, 10))
    return a.inside("#4fb59a", [(12, 19), (13, 19), (13, 18), (18, 16), (19, 16), (5, 17), (12, 6), (17, 6), (18, 6)])


@art("silver")
def _(a):  # 岩からくるりと生える、ひげ状の自然銀
    a.poly("#6d6672", (3, 21), (4, 16), (11, 14), (19, 16), (21, 21)).poly("#8d8693", (4, 16), (11, 14), (14, 16), (6, 18))
    for pts in (
        [(9, 15), (8, 11), (5, 9), (3, 6), (4, 3), (7, 3), (8, 5), (6, 6)],
        [(12, 15), (13, 10), (11, 6), (12, 2), (15, 1), (17, 3), (15, 5)],
        [(15, 16), (16, 12), (19, 10), (21, 7), (20, 5)],
    ):
        a.d.line(pts, fill=a.c(1), width=3)
        a.line(4, *pts)
    return a


@art("gold")
def _(a):  # 丸くこぶ立った大きな金塊
    for x, y, r in ((7, 14, 6), (15, 14, 6), (11, 9, 6), (16, 8, 4)):
        a.oval(1, x - r, y - r, x + r, y + r).oval(2, x - r, y - r, x + r - 2, y + r - 2)
        a.oval(3, x - r + 1, y - r + 1, x, y - 1)
    return a.dots(0, (11, 14), (12, 15), (13, 11), (7, 9)).glint(8, 6, True).glint(17, 6)


@art("gem-crystal")
def _(a):  # まっすぐ立つ1本の水晶
    prism(a, 7, 9, 1, 22, 6)
    return a.line("#ffffff", (9, 8), (9, 17)).line(1, (12, 13), (15, 10)).glint(18, 4)


@art("gem-amethyst")
def _(a):  # 灰色の岩の空洞に、紫の結晶がびっしり（晶洞）
    a.oval("#7d766f", 1, 3, 22, 21).oval("#a59d92", 1, 3, 20, 18).oval("#e9e2ee", 4, 5, 20, 20).oval(0, 5, 6, 19, 19)
    for x, y in ((6, 12), (9, 8), (13, 8), (16, 11), (9, 14), (13, 13)):
        a.poly(2, (x - 2, y + 4), (x, y - 1), (x + 2, y + 4)).line(4, (x, y), (x - 1, y + 3)).dots(1, (x + 1, y + 3), (x + 1, y + 2))
    return a


@art("gem-citrine")
def _(a):  # 3本の束になった黄水晶
    prism(a, 2, 6, 9, 21, 4)
    prism(a, 15, 6, 7, 21, 4)
    return prism(a, 7, 8, 1, 22, 5).glint(5, 5)


@art("gem-rose-quartz")
def _(a):  # ハート形
    a.oval(2, 2, 4, 12, 13).oval(2, 11, 4, 21, 13).poly(2, (2, 10), (21, 10), (12, 21), (11, 21))
    a.poly(1, (21, 9), (12, 21), (11, 20), (18, 10)).oval(3, 4, 5, 9, 9).line(4, (5, 7), (7, 6))
    return a.line(3, (13, 6), (16, 5))


@art("gem-onyx")
def _(a):  # 黒い四角の印石に、白い縞が1本
    a.poly(1, (4, 5), (7, 2), (17, 2), (20, 5), (20, 18), (17, 21), (7, 21), (4, 18))
    a.poly(2, (4, 5), (7, 2), (17, 2), (15, 5), (7, 6), (7, 17), (4, 18))
    a.poly("#f2efe8", (4, 13), (20, 8), (20, 11), (4, 16)).line("#b9b4c0", (4, 16), (20, 11))
    return a.line(4, (8, 4), (13, 4))


@art("gem-tigers-eye")
def _(a):  # 虎の縞と、縦に開いた瞳
    a.oval(1, 1, 4, 22, 19).oval(2, 1, 4, 20, 17)
    for x in (4, 7, 16, 19):
        a.inside(0, [(x + (y // 5) % 2, y) for y in range(3, 21)])
    a.oval("#f0c040", 8, 5, 15, 18).poly("#1c1410", (11, 5), (13, 11), (11, 18), (10, 11))
    return a.dots("#fff6d0", (10, 8), (9, 9), (10, 9))


@art("gem-agate")
def _(a):  # 輪切りにした断面。年輪のような縞の真ん中に小さな水晶
    for i, tone in enumerate(("#8a5a44", 2, "#f6e6d2", 1, "#f0c8a0", "#7a4632", "#dfeaf2")):
        a.oval(tone, 1 + i * 1.5, 2 + i * 1.4, 22 - i * 1.5, 21 - i * 1.5)
    return a.dots("#ffffff", (11, 11), (12, 12), (10, 12)).dots("#9fb4c4", (12, 11), (11, 13))


@art("gem-jasper")
def _(a):  # まだら模様の卵石
    a.oval(1, 4, 1, 20, 22).oval(2, 4, 1, 18, 20)
    a.oval("#d99a4a", 6, 5, 11, 9).oval("#5c2018", 12, 9, 17, 14).oval("#d99a4a", 7, 14, 12, 18).oval("#5c2018", 6, 11, 8, 13)
    return a.dots("#d99a4a", (14, 5), (15, 17), (14, 18)).dots(4, (8, 3), (9, 3), (7, 4))


@art("gem-carnelian")
def _(a):  # 古代の印章：指輪にはまった石に彫り込み
    a.d.arc((5, 9, 18, 22), 0, 360, fill=rgb("#d9a83a") + (255,), width=2)
    a.oval("#a87820", 4, 1, 19, 14).oval(2, 5, 2, 18, 13).oval(3, 6, 3, 12, 7)
    return a.line(0, (11, 5), (11, 11)).line(0, (8, 8), (14, 8)).dots(0, (9, 6), (13, 6), (9, 10), (13, 10)).dots(4, (7, 5), (8, 4))


@art("gem-garnet")
def _(a):  # ザクロの実：割れ目から赤い粒がのぞく
    a.oval("#7a2a30", 2, 4, 21, 22).oval("#a8434a", 2, 4, 19, 20).poly("#a8434a", (9, 5), (8, 1), (11, 3), (12, 1), (13, 3), (16, 1), (14, 5))
    a.poly("#f0c8a8", (6, 9), (15, 7), (18, 13), (13, 19), (7, 17))
    for x, y in ((8, 10), (11, 9), (14, 9), (9, 13), (12, 12), (15, 12), (10, 16), (13, 15)):
        a.poly(2, (x - 1, y - 1), (x + 1, y - 1), (x + 1, y + 1), (x - 1, y + 1)).dots("#ff9aa8", (x - 1, y - 1)).dots(0, (x + 1, y + 1))
    return a


@art("gem-fluorite")
def _(a):  # 重なり合う立方体。紫と緑
    def cube(x, y, s, t):
        h = s // 2
        a.poly(t[3], (x, y + h), (x + s, y), (x + 2 * s, y + h), (x + s, y + s))
        a.poly(t[2], (x, y + h), (x + s, y + s), (x + s, y + 2 * s), (x, y + h + s))
        a.poly(t[1], (x + s, y + s), (x + 2 * s, y + h), (x + 2 * s, y + h + s), (x + s, y + 2 * s))
    green = ["#%02x%02x%02x" % c[:3] for c in ramp("#5cc09a")]
    cube(8, 1, 7, range(5))
    cube(1, 9, 6, green)
    cube(11, 12, 5, range(5))
    return a.dots("#ffffff", (14, 2), (15, 2), (7, 10), (16, 13))


@art("gem-lapis-lazuli")
def _(a):  # 夜空：四角く磨いた青に、金の星と白い雲
    a.poly(1, (3, 3), (20, 2), (21, 19), (4, 21)).poly(2, (3, 3), (20, 2), (18, 16), (4, 18))
    a.line("#dfe6f4", (5, 15), (9, 13), (12, 14), (17, 11)).line(3, (6, 16), (10, 14))
    a.dots("#ffd860", (6, 6), (10, 4), (15, 5), (13, 9), (18, 8), (8, 10), (11, 18), (16, 17), (6, 19), (19, 14))
    return a.dots("#fff4b8", (14, 9), (13, 8), (13, 10), (12, 9))


@art("gem-turquoise")
def _(a):  # 空色の石に黒い網目
    a.poly(2, (5, 5), (11, 2), (18, 4), (22, 10), (20, 17), (13, 21), (5, 19), (2, 12))
    a.poly(3, (5, 5), (11, 2), (18, 4), (12, 7), (4, 9)).poly(1, (22, 10), (20, 17), (13, 21), (8, 20), (17, 15))
    v = "#3a2c28"
    a.line(v, (5, 5), (8, 10), (4, 15)).line(v, (8, 10), (14, 9), (18, 4)).line(v, (14, 9), (16, 15), (21, 14))
    return a.line(v, (16, 15), (12, 20)).line(v, (8, 10), (11, 15), (16, 15)).dots(4, (8, 5), (9, 4), (11, 11))


@art("gem-moonstone")
def _(a):  # 三日月が中に浮かぶ、夜の丸い石
    a.oval("#46587e", 2, 2, 21, 21).oval("#6f86b4", 2, 2, 19, 19).oval("#f8fbff", 5, 5, 17, 17).oval("#6f86b4", 9, 4, 19, 15)
    return a.dots("#cfe0ff", (15, 6), (17, 10), (14, 9)).dots("#ffffff", (15, 7)).inside("#b8cdf0", [(6, 14), (7, 15), (8, 16)])


@art("gem-malachite")
def _(a):  # ぶどうのような丸い房に、緑の輪
    for x, y, r in ((7, 8, 6), (16, 8, 5), (12, 15, 7)):
        for k in range(r, 0, -1):
            a.oval((1, 3, 0, 2)[(r - k) % 4], x - k, y - k, x + k, y + k)
    return a.dots(4, (5, 4), (6, 3), (14, 5), (9, 11))


@art("gem-peridot")
def _(a):  # 隕石の中に光る黄緑の粒（パラサイト）
    a.poly("#5f6068", (4, 5), (12, 1), (20, 5), (22, 13), (17, 21), (7, 21), (1, 14)).poly("#8c8e98", (4, 5), (12, 1), (20, 5), (10, 7), (2, 12))
    for x, y, r in ((7, 9, 3), (14, 6, 2), (16, 13, 3), (9, 16, 3)):
        a.oval(1, x - r, y - r, x + r, y + r).oval(2, x - r, y - r, x + r - 1, y + r - 1).dots(4, (x - 1, y - 1), (x, y - 1))
    return a


@art("gem-amber")
def _(a):  # 中に虫を閉じ込めた樹脂のしずく
    a.poly(2, (12, 1), (18, 9), (18, 9), (5, 9)).oval(1, 3, 6, 20, 22).oval(2, 3, 6, 18, 20).oval(3, 5, 9, 11, 14)
    b = "#3a1c0c"
    a.oval(b, 10, 12, 13, 17).dots(b, (11, 11), (12, 11), (11, 10), (12, 10)).line(b, (9, 12), (7, 10)).line(b, (14, 12), (16, 10))
    a.line(b, (9, 14), (7, 14)).line(b, (14, 14), (16, 14)).line(b, (9, 16), (7, 18)).line(b, (14, 16), (16, 18))
    return a.line(4, (11, 3), (8, 8))


@art("gem-pearl")
def _(a):  # 開いた貝の中の真珠
    a.poly("#8a7488", (2, 9), (6, 2), (12, 1), (18, 2), (21, 9), (17, 13), (6, 13)).poly("#e8c8d4", (4, 9), (7, 4), (12, 3), (17, 4), (19, 9), (16, 12), (7, 12))
    for x in (8, 12, 16):
        a.line("#c898ac", (12, 12), (x, 4))
    a.poly("#6f5c70", (1, 14), (22, 14), (18, 21), (12, 22), (5, 21)).poly("#a48ca0", (1, 14), (22, 14), (18, 17), (5, 17))
    return a.oval("#c9bcc4", 7, 8, 16, 17).oval("#fbf6f2", 7, 8, 15, 16).dots("#ffffff", (9, 10), (10, 10)).dots("#f4c8d8", (12, 14), (13, 13), (11, 15))


@art("gem-labradorite")
def _(a):  # 暗い灰色の割れ石に、蝶の羽のような青い光
    a.t = ramp("#4a5662")
    a.poly(1, (3, 7), (9, 2), (18, 3), (22, 11), (17, 21), (7, 20), (1, 14)).poly(2, (3, 7), (9, 2), (18, 3), (9, 7), (2, 12))
    a.poly("#1f6cf0", (5, 14), (16, 5), (20, 10), (10, 18)).poly("#38c8f0", (7, 13), (15, 7), (17, 9), (10, 15))
    return a.line("#ffd060", (10, 18), (19, 11)).line("#d8fbff", (8, 12), (14, 8)).line(0, (12, 6), (14, 16))


@art("gem-tourmaline")
def _(a):  # スイカのような輪切り：赤い芯に白い輪、緑の皮
    a.poly("#1f7a48", (12, 1), (21, 17), (19, 21), (4, 21), (2, 17), (11, 1)).poly("#54c07c", (12, 3), (18, 16), (17, 19), (6, 19), (5, 16), (11, 3))
    a.poly("#f4f7ea", (12, 6), (16, 15), (15, 17), (8, 17), (7, 15), (11, 6)).poly(2, (12, 8), (15, 15), (14, 16), (9, 16), (8, 15), (11, 8))
    return a.dots(4, (11, 10), (10, 12)).line("#c8f4d4", (10, 5), (6, 14))


@art("gem-ruby")
def _(a):  # 金の爪に留まった、角の丸い四角のルビー
    facets(a, [(6, 2), (17, 2), (21, 6), (21, 17), (17, 21), (6, 21), (2, 17), (2, 6)], 0.55)
    a.line(4, (8, 8), (12, 8)).dots(4, (8, 9)).dots("#ff8aa0", (14, 14), (15, 13), (14, 15))
    for x, y in ((3, 3), (20, 3), (3, 20), (20, 20)):
        a.oval("#f0c040", x - 1, y - 1, x + 1, y + 1)
    return a


@art("gem-sapphire")
def _(a):  # 横長のだ円を、小さなダイヤが囲む
    for i in range(16):
        x, y = 11.5 + math.cos(i / 16 * math.tau) * 10, 11.5 + math.sin(i / 16 * math.tau) * 8.5
        a.oval("#dfeaf6" if i % 2 else "#9fb2c8", x - 1.4, y - 1.4, x + 1.4, y + 1.4)
    facets(a, ngon(10, 8, 6.5), 0.55)
    return a.line(4, (8, 9), (11, 8)).glint(4, 5)


@art("gem-aquamarine")
def _(a):  # 海の水：しずくの中で波が立つ
    a.poly(2, (12, 1), (19, 11), (4, 11)).oval(2, 3, 7, 20, 22)
    a.inside(3, [(x, y) for y in range(24) for x in range(24) if y < 12])
    a.inside(1, [(x, y) for x in range(24) for y in range(24) if y > 13 + 1.6 * math.sin(x * 0.9)])
    a.inside("#ffffff", [(x, round(13 + 1.6 * math.sin(x * 0.9))) for x in range(24)])
    a.inside(0, [(x, y) for x in range(24) for y in range(24) if y > 18 + 1.2 * math.sin(x * 0.9 + 2)])
    return a.line(4, (11, 4), (8, 9))


@art("gem-sunstone")
def _(a):  # 太陽：丸い石から光条が出て、中に銅の粒
    for i in range(8):
        t = i / 8 * math.tau
        p = lambda r, o: (11.5 + math.cos(t + o) * r, 11.5 + math.sin(t + o) * r)
        a.poly("#f8c048", p(11.4, 0), p(7, 0.35), p(7, -0.35))
    a.oval(1, 4, 4, 19, 19).oval(2, 4, 4, 17, 17).oval(3, 6, 6, 11, 10)
    return a.dots("#ffe890", (8, 13), (12, 8), (14, 12), (10, 16), (13, 15), (15, 9), (9, 10), (11, 12))


@art("gem-inca-rose")
def _(a):  # バラの花のように重なる、桃色と白の縞
    for i, tone in enumerate((0, 2, "#fbe4e6", 1, 3, "#fbe4e6", 1)):
        r = 10.5 - i * 1.5
        a.poly(tone, *[(11.5 + math.cos(k / 10 * math.tau + i * 0.5) * r * (1 if k % 2 else 0.84), 11.5 + math.sin(k / 10 * math.tau + i * 0.5) * r * (1 if k % 2 else 0.84)) for k in range(10)])
    return a.dots("#ffffff", (7, 6), (8, 5))


@art("gem-apatite")
def _(a):  # ずんぐりした六角柱
    a.poly(3, (6, 3), (17, 3), (21, 7), (17, 11), (6, 11), (2, 7)).poly(4, (7, 5), (15, 5), (12, 7), (5, 7))
    a.poly(2, (2, 7), (6, 11), (6, 21), (2, 17)).poly(1, (6, 11), (17, 11), (17, 21), (6, 21)).poly(0, (17, 11), (21, 7), (21, 17), (17, 21))
    return a.line(2, (8, 12), (8, 19)).line(3, (9, 12), (9, 17))


@art("gem-zircon")
def _(a):  # 上下がとがった四角柱が、母岩に刺さる
    a.poly("#6e625c", (1, 22), (3, 16), (10, 13), (20, 16), (22, 22)).poly("#92847a", (3, 16), (10, 13), (14, 15), (5, 19))
    a.poly(3, (12, 0), (7, 6), (7, 15), (12, 18)).poly(1, (12, 0), (17, 6), (17, 15), (12, 18)).poly(2, (12, 1), (14, 6), (14, 16), (12, 18))
    return a.line("#ffffff", (9, 6), (9, 13)).line(0, (7, 6), (12, 7), (17, 6)).glint(19, 4)


@art("gem-topaz")
def _(a):  # 金具から下がる、しずく形のペンダント
    a.d.arc((9, 0, 14, 5), 0, 360, fill=rgb("#c89030") + (255,), width=1)
    facets(a, [(12, 4), (16, 9), (19, 14), (18, 19), (14, 22), (9, 22), (5, 19), (4, 14), (7, 9), (11, 4)], 0.55, 11.5, 14.5)
    return a.line(4, (9, 11), (8, 14)).poly("#c89030", (10, 4), (13, 4), (14, 7), (9, 7))


@art("gem-iolite")
def _(a):  # 羅針盤：海を渡る人が使ったという石。向きで色が分かれる
    a.oval("#a8843c", 1, 1, 22, 22).oval("#dcb860", 1, 1, 20, 20).oval(1, 4, 4, 19, 19)
    a.poly(4, (11, 5), (13, 11), (12, 12), (10, 11)).poly(2, (12, 18), (10, 12), (11, 11), (13, 12))
    return a.dots("#f0e4b8", (11, 2), (12, 2), (2, 11), (21, 11), (11, 21), (12, 21)).dots("#ffffff", (11, 11), (12, 12))


@art("gem-azurite")
def _(a):  # 青い薄片が放射状に集まった、花のような玉
    for i in range(12):
        t = i / 12 * math.tau
        p = lambda r, o: (11.5 + math.cos(t + o) * r, 11.5 + math.sin(t + o) * r)
        a.poly((2, 1, 3)[i % 3], p(11, 0.18), p(11, -0.18), p(2, -0.6), p(2, 0.6))
    a.oval(0, 8, 8, 15, 15).oval(3, 9, 9, 13, 13)
    return a.dots("#3fae7c", (4, 17), (5, 18), (18, 18), (19, 6)).dots(4, (10, 10), (11, 10))


@art("gem-emerald")
def _(a):  # 角を落とした長方形の階段カット
    o = lambda i: [(5 + i, 3 + i), (7 + i, 1 + i), (16 - i, 1 + i), (18 - i, 3 + i), (18 - i, 20 - i), (16 - i, 22 - i), (7 + i, 22 - i), (5 + i, 20 - i)]
    a.poly(1, *o(0)).poly(3, (5, 3), (7, 1), (16, 1), (12, 6), (9, 8), (9, 15), (5, 20)).poly(2, *o(2)).poly(0, (18, 3), (18, 20), (16, 22), (15, 18), (15, 5))
    a.poly(3, *o(4)).poly(2, (14, 7), (14, 17), (9, 17))
    return a.line("#eafff2", (9, 7), (12, 7)).line("#eafff2", (9, 8), (9, 10))


def opal(a, base, spots):
    a.oval(base[0], 1, 3, 22, 20).oval(base[1], 1, 3, 20, 18)
    for x, y, tone in spots:
        a.poly(tone, (x, y - 2), (x + 2, y), (x + 1, y + 2), (x - 1, y + 1))
    return a.line("#ffffff", (6, 6), (9, 5))


@art("gem-opal")
def _(a):  # 乳白の石に、淡い虹のかけら
    return opal(a, ("#a8bccc", "#eef4f6"), ((6, 11, "#ff9ab0"), (11, 8, "#8ce0c0"), (16, 9, "#ffd070"), (10, 14, "#90b8ff"), (15, 14, "#f0a0e0"), (18, 12, "#90e8f0")))


@art("gem-tanzanite")
def _(a):  # 山の形：キリマンジャロのふもとで採れる三角の石
    a.poly(2, (11, 1), (12, 1), (22, 20), (20, 22), (3, 22), (1, 20)).poly(3, (11, 1), (1, 20), (9, 14)).poly(0, (12, 1), (22, 20), (14, 14)).poly(1, (3, 22), (20, 22), (14, 14), (9, 14))
    a.poly("#a45ad8", (11, 6), (12, 6), (14, 14), (9, 14)).poly("#ffffff", (11, 1), (12, 1), (15, 7), (13, 6), (11, 8), (9, 6), (8, 7))
    return a


@art("gem-spinel")
def _(a):  # 八面体。ルビーと違い、上下の三角がくっきり
    a.poly(3, (11, 1), (1, 12), (9, 13)).poly(2, (11, 1), (9, 13), (22, 12)).poly(1, (1, 12), (9, 13), (11, 23)).poly(0, (22, 12), (9, 13), (11, 23))
    a.line(4, (11, 2), (9, 12)).line(4, (2, 12), (9, 13), (21, 12))
    return a.glint(6, 6)


@art("gem-morganite")
def _(a):  # 六角の桃色の石をはめた指輪
    a.d.arc((4, 8, 19, 23), 0, 360, fill=rgb("#e0a088") + (255,), width=2)
    facets(a, ngon(6, 8, 7, 0, 11.5, 8), 0.55, 11.5, 8)
    return a.line("#ffffff", (9, 6), (11, 5)).dots("#fff0d8", (5, 14), (5, 15))


@art("gem-kunzite")
def _(a):  # 縦に筋の入った、平たい薄紫の板
    a.poly(2, (7, 2), (15, 1), (18, 6), (17, 21), (8, 22), (5, 17)).poly(3, (7, 2), (11, 2), (11, 22), (8, 22), (5, 17)).poly(1, (15, 1), (18, 6), (17, 21), (14, 21))
    for x in (8, 13, 16):
        a.line(4 if x == 8 else 2 if x == 16 else 1, (x, 5), (x, 18))
    return a.glint(19, 4).dots(4, (10, 4), (10, 5), (10, 6))


@art("gem-cats-eye")
def _(a):  # 猫の顔。瞳が縦に光る
    a.poly(1, (2, 1), (8, 6), (3, 13)).poly(1, (21, 1), (15, 6), (20, 13)).poly(3, (3, 3), (6, 6), (4, 9)).poly(3, (20, 3), (17, 6), (19, 9))
    a.oval(1, 1, 5, 22, 21).oval(2, 1, 5, 20, 19)
    for x in (4, 14):
        a.oval("#fff8c8", x, 10, x + 5, 15).line("#1c1a10", (x + 2, 10), (x + 2, 15)).line("#1c1a10", (x + 3, 11), (x + 3, 14))
    return a.dots("#5a4a18", (11, 16), (12, 16), (10, 18), (13, 18), (11, 17), (12, 17)).line(4, (8, 7), (11, 7))


@art("gem-jade")
def _(a):  # 勾玉
    a.oval(2, 5, 1, 19, 15).poly(2, (19, 7), (19, 14), (13, 21), (5, 22), (4, 20), (10, 17), (12, 13)).poly(1, (19, 8), (18, 15), (12, 21), (5, 22), (13, 18), (17, 12))
    a.oval(3, 7, 3, 12, 8).dots(4, (8, 5), (9, 4)).oval("#1c1a24", 11, 6, 14, 9)
    return a.dots(3, (13, 14), (12, 16), (10, 18))


@art("gem-heliodor")
def _(a):  # 日の出：水平線から昇る太陽を抱いた六角柱
    a.poly(2, (6, 4), (12, 1), (18, 4), (18, 19), (12, 22), (6, 19)).poly(3, (6, 4), (12, 1), (12, 22), (6, 19)).poly(4, (6, 4), (12, 1), (18, 4), (12, 7))
    a.oval("#f07028", 8, 11, 16, 19).oval("#ffb040", 9, 12, 14, 17)
    a.line("#fff8d0", (12, 9), (12, 10)).line("#f07028", (7, 11), (8, 12)).line("#f07028", (16, 12), (17, 11))
    return a.poly(1, (6, 17), (12, 19), (18, 17), (18, 19), (12, 22), (6, 19))


@art("gem-sphene")
def _(a):  # くさび形（名はギリシャ語のくさび）。先から虹がこぼれる
    a.poly(3, (1, 6), (9, 2), (12, 8), (5, 11)).poly(2, (9, 2), (18, 4), (12, 8)).poly(1, (12, 8), (18, 4), (15, 15), (11, 21)).poly(2, (5, 11), (12, 8), (11, 21))
    for i, c in enumerate(("#ff5d6c", "#ffb347", "#ffe45c", "#5ed68a", "#4aa8ff")):
        a.line(c, (16, 11 + i), (22, 9 + i * 3))
    return a.line(4, (3, 6), (8, 3))


def brilliant(a, y=3):
    """横から見たブリリアントカット"""
    a.poly(3, (6, y), (17, y), (22, y + 6), (1, y + 6)).poly(4, (6, y), (11, y), (8, y + 6), (1, y + 6)).poly(2, (17, y), (22, y + 6), (15, y + 6), (13, y))
    a.poly(3, (1, y + 7), (8, y + 7), (11, y + 18)).poly(4, (8, y + 7), (15, y + 7), (11, y + 18)).poly(1, (15, y + 7), (22, y + 7), (12, y + 18))
    return a.line(1, (1, y + 6), (22, y + 6)).line(2, (8, y + 7), (11, y + 17))


@art("gem-diamond")
def _(a):  # いちばん見慣れた、あのダイヤの形
    a.t = ramp("#a8d4ec")
    brilliant(a)
    return a.glint(6, 6, True).glint(19, 3).dots("#ffb0d0", (12, 13)).dots("#fff0a0", (13, 11))


@art("gem-alexandrite")
def _(a):  # 左は昼の緑、右は灯りの下の赤
    pts = ngon(10, 9, 10.5)
    facets(a, pts, 0.55)
    red = Art("#c02c4c")
    facets(red, pts, 0.55)
    a.im.paste(red.im.crop((12, 0, 24, 24)), (12, 0))
    return a.line("#ffffff", (12, 2), (12, 21)).dots("#fff4a0", (5, 3), (6, 2), (4, 4)).dots("#ffb050", (19, 20), (18, 21))


@art("gem-paraiba")
def _(a):  # 南の海の色のしずく。まわりへネオンがにじむ
    a.oval("#0a6a8c", 1, 5, 22, 23).poly("#0a6a8c", (12, 0), (20, 10), (3, 10))
    a.poly(2, (12, 3), (17, 11), (6, 11)).oval(2, 4, 8, 19, 21).oval("#80fff0", 6, 10, 16, 19).oval("#e8fffc", 8, 12, 12, 16)
    return a.line("#f8f060", (14, 6), (12, 10), (15, 10), (13, 14))


@art("gem-black-opal")
def _(a):  # 割れた黒い原石の断面で燃える虹
    a.poly("#4a3c38", (2, 6), (8, 1), (17, 2), (22, 8), (20, 18), (13, 22), (4, 19), (1, 12)).poly("#6c5a52", (2, 6), (8, 1), (17, 2), (10, 5), (3, 11))
    a.poly("#10162a", (4, 9), (10, 5), (17, 5), (20, 9), (18, 16), (12, 20), (6, 17))
    for x, y, tone in ((7, 11, "#ff3c50"), (11, 8, "#ff9a28"), (15, 7, "#f8f040"), (17, 11, "#38e070"), (15, 15, "#28c8ff"), (11, 17, "#7858ff"), (8, 15, "#f048c0"), (12, 12, "#38e8c0")):
        a.poly(tone, (x, y - 2), (x + 2, y), (x + 1, y + 2), (x - 1, y + 1))
    return a.dots("#ffffff", (11, 8), (15, 7), (12, 12))


@art("gem-pink-diamond")
def _(a):  # 真上から見た丸いダイヤ。真ん中に星形の面
    a.t = ramp("#f48cb4")
    facets(a, ngon(16, 11), 0.62)
    a.poly(4, *[(11.5 + math.sin(i / 16 * math.tau) * (7.5 if i % 2 == 0 else 4), 11.5 - math.cos(i / 16 * math.tau) * (7.5 if i % 2 == 0 else 4)) for i in range(16)])
    a.poly(3, *ngon(8, 4.2)).poly("#ffffff", (8, 9), (12, 8), (9, 13))
    return a.glint(19, 4)


@art("gem-blue-diamond")
def _(a):  # 白いダイヤに囲まれた、鎖つきの大粒（ホープのように）
    a.line("#c8d4e4", (1, 1), (6, 6)).line("#c8d4e4", (22, 1), (17, 6))
    for i in range(14):
        x, y = 11.5 + math.sin(i / 14 * math.tau) * 9, 13.5 - math.cos(i / 14 * math.tau) * 8.5
        a.oval("#f2f8ff" if i % 2 else "#b4c4d8", x - 1.5, y - 1.5, x + 1.5, y + 1.5)
    a.t = ramp("#3a74d8")
    facets(a, ngon(8, 7.5, 7, 0.5, 11.5, 13.5), 0.5, 11.5, 13.5)
    return a.line("#ffffff", (9, 11), (11, 10))


@art("gem-star-ruby")
def _(a):  # 赤い半球に六条の星
    return star6(dome(a, 1, 1, 21, 21))


@art("gem-star-sapphire")
def _(a):  # 青い夜の星形：石そのものが星に見える
    pts = [(11.5 + math.sin(i / 12 * math.tau) * (11 if i % 2 == 0 else 7), 11.5 - math.cos(i / 12 * math.tau) * (11 if i % 2 == 0 else 7)) for i in range(12)]
    facets(a, pts, 0.6)
    a.oval(1, 5, 5, 18, 18)
    for x, y in ((0, -5), (0, 5), (-4, -3), (4, 3), (-4, 3), (4, -3)):
        a.line("#e4efff", (11, 11), (11 + x, 11 + y))
    return a.dots("#ffffff", (11, 11), (12, 11), (11, 12), (12, 12), (11, 10))


@art("gem-padparadscha")
def _(a):  # 蓮の花
    a.poly("#3f8a5c", (1, 18), (22, 18), (17, 22), (6, 22))
    a.poly(1, (1, 9), (8, 12), (11, 20), (4, 18)).poly(1, (22, 9), (15, 12), (12, 20), (19, 18))
    a.poly(2, (5, 4), (11, 10), (11, 20), (5, 15)).poly(2, (18, 4), (12, 10), (12, 20), (18, 15)).poly(3, (12, 1), (16, 9), (12, 20), (11, 20), (7, 9), (11, 1))
    return a.line(4, (11, 4), (11, 14)).line(3, (6, 7), (8, 14)).line(1, (12, 15), (12, 19)).dots("#ffe070", (11, 17), (12, 17), (10, 18), (13, 18))


@art("gem-red-beryl")
def _(a):  # 白い岩から顔を出す、短い赤い六角柱が2本
    a.poly("#b8a898", (1, 21), (3, 14), (9, 12), (18, 13), (22, 19), (20, 22), (4, 22)).poly("#dccfc0", (3, 14), (9, 12), (18, 13), (12, 16), (4, 18))
    for x, y, w, h in ((4, 3, 8, 13), (13, 8, 6, 9)):
        a.poly(3, (x, y + 2), (x + w // 2, y), (x + w, y + 2), (x + w // 2, y + 4)).poly(2, (x, y + 2), (x + w // 2, y + 4), (x + w // 2, y + h), (x, y + h - 2))
        a.poly(1, (x + w // 2, y + 4), (x + w, y + 2), (x + w, y + h - 2), (x + w // 2, y + h)).dots(4, (x + 1, y + 5), (x + 1, y + 6))
    return a


def main():
    source = (ROOT / "lib/mining.ts").read_text()
    colors = dict(re.findall(r'id: "(coal|iron|copper|silver|gold)".*?color: "(#\w{6})"', source, re.S))
    colors.update(re.findall(r'"(gem-[\w-]+)",.*?"(#\w{6})"\)', source))
    ids = re.findall(r'"([\w-]+)"', (ROOT / "lib/oreSprites.ts").read_text().split("ORE_SPRITE_IDS = [")[1].split("]")[0])
    assert set(ids) == set(ART), set(ids) ^ set(ART)
    sheet = Image.new("RGBA", (CELL * COLS, CELL * math.ceil(len(ids) / COLS)))
    for i, ore_id in enumerate(ids):
        sheet.paste(ART[ore_id](Art(colors[ore_id])).finish(), (i % COLS * CELL, i // COLS * CELL))
    sheet.save(ROOT / "public/sprites/ores.png", optimize=True)


if __name__ == "__main__":
    main()
