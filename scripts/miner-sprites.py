"""炭鉱夫がツルハシを両手で握って掘るドット絵を描いて public/sprites/miner-dig.png に並べる。

使い方: python3 scripts/miner-sprites.py（Pillow が要る）
横がコマ（lib/minerSprite.ts の MINER_FRAMES と同じ順）、縦がツルハシの段（石・鉄・鋼・金剛）。
頭・胴・脚は手で置いたドット、腕とツルハシは握る位置と角度から1コマずつ描く。
手はいつも柄の上に置くので、どのコマでもツルハシが手から離れない。
"""
import math
from pathlib import Path

from PIL import Image

W, H = 26, 48
FEET = 44  # 足の裏のすぐ下の行（＝地面の上端）
ROOT = Path(__file__).resolve().parent.parent

PALETTE = {
    "K": "#1c1820",
    "W": "#ffffff", "w": "#dfe0ea", "g": "#a9abbd",
    "Y": "#ffe23a", "y": "#d99a00",
    "S": "#f8d0b8", "s": "#d99a86",
    "R": "#ff7472", "r": "#d2424c",
    "H": "#3a3342",
    "O": "#fbbd24", "o": "#cc860c",
    "L": "#8dbbe8", "B": "#5a8ec4", "b": "#3c6799",
    "T": "#a85a4a", "t": "#70352f",
    "N": "#a9713f", "n": "#6f4526",
    "D": "#8a6a4c", "d": "#5e4632",
}
# ツルハシの頭（明・中・暗）。村の絵（VillageArt の PICK_HEAD）と同じ色みにする
HEADS = [
    ("#cdc7bd", "#8b8680", "#5c5854"),
    ("#e6a283", "#b5694a", "#7c4030"),
    ("#c3d2e2", "#7f93a8", "#505f73"),
    ("#dcfbff", "#7fe0f0", "#3a9fb8"),
]

HEAD = """
.....KKKKKK......
...KKWWWWWwKK....
..KWWWWWWWWwwK...
.KWWWWWWWWKKKwK..
.KWWWWWWWKYYYKK..
.KwWWWWWwKYWYKK..
.KgKgKgKgKyYyKK..
KWWWWWWWWWKKKWWWK
KgwwwwwwwwwwwwwgK
.KKKKKKKKKKKKKKK.
..KHSKKKSSKKSK...
..KHSSWKSSWKSK...
..KHsSSSRRSSSK...
..KHsSSRWRRSSK...
..KHSHHRRRrHHK...
..KHHHHHrrHHHHK..
...KsHHKKKKHHK...
....KsSSSSSsK....
"""
TORSO = """
....KOLOOOOLOK...
...KOOLOOOOLOoK..
...KOOYBBBBYBoK..
...KoBBBBBBBBbK..
...KBBLLLLBBBbK..
...KBBBbbBBBbbK..
...KBBBBBBBBbbK..
"""
LEGS = """
...KBBBbKBBBbK...
...KLBBbKLBBbK...
...KBBbbKBBbbK...
..KTTTTKKTTTTK...
..KTTTtTKTTTtTK..
..KKKKKKKKKKKKK..
"""
# 腰を落として踏みこんだ脚
CROUCH = """
..KBBBBbKBBBbbK..
.KLBBbKKKKLBBbK..
.KTTTTK..KTTTTTK.
.KTTTtTK.KTTTtTK.
.KKKKKKK.KKKKKKK.
"""


def rgba(h):
    return tuple(int(h[i : i + 2], 16) for i in (1, 3, 5)) + (255,)


def art(text):
    return text.strip("\n").split("\n")


def put(im, x, y, color):
    if 0 <= x < W and 0 <= y < H:
        im.putpixel((x, y), color)


def stamp(im, rows, ox, oy):
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != ".":
                put(im, ox + x, oy + y, rgba(PALETTE[ch]))


def outlined(im, layer):
    """layer の絵を、まわりに墨の輪郭を付けて im に重ねる"""
    for (x, y), color in layer.items():
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (x + dx, y + dy) not in layer:
                put(im, x + dx, y + dy, rgba(PALETTE["K"]))
    for (x, y), color in layer.items():
        put(im, x, y, rgba(color))


def pick(im, grip, angle, length, level):
    """grip（柄尻）から angle（度。0=右、90=上）へ伸びるツルハシ"""
    a = math.radians(angle)
    ux, uy = math.cos(a), -math.sin(a)
    light, mid, dark = HEADS[level]
    shaft, head = {}, {}
    for y in range(-4, H + 4):
        for x in range(-4, W + 4):
            dx, dy = x - grip[0], y - grip[1]
            u, v = dx * ux + dy * uy, dx * -uy + dy * ux
            if 0 <= u <= length and -1.0 <= v < 0.95:
                shaft[x, y] = PALETTE["N" if v * (1 if ux >= 0 else -1) < 0 else "n"]
            # 頭は両端が柄のほうへ反った弧。先へ行くほど細い
            along = abs(v)
            if along <= 7.2:
                off = u - (length - 0.055 * v * v)
                half = 1.75 - along * 0.17
                if abs(off) <= half:
                    tone = mid
                    if off > half - 1.1:
                        tone = light
                    elif off < -half + 0.8:
                        tone = dark
                    if along > 5.6:
                        tone = light
                    head[x, y] = tone
    outlined(im, shaft)
    outlined(im, head)


def limb(im, shoulder, elbow, hand, shade=False):
    """袖（肩→ひじ→手首）と白い手袋"""
    layer = {}
    for (x0, y0), (x1, y1) in ((shoulder, elbow), (elbow, hand)):
        steps = max(abs(x1 - x0), abs(y1 - y0), 1) * 2
        for i in range(round(steps) + 1):
            x, y = x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps
            for ox in (0, 1):
                for oy in (0, 1):
                    k = (math.floor(x) + ox, math.floor(y) + oy)
                    tone = "o" if shade or oy == 1 else "O"
                    if layer.get(k) != PALETTE["O"]:
                        layer[k] = PALETTE[tone]
    outlined(im, layer)
    hx, hy = math.floor(hand[0]), math.floor(hand[1])
    glove = {(hx + i, hy + j): PALETTE["w" if j == 2 or i == 2 else "W"] for i in range(3) for j in range(3)}
    outlined(im, glove)


def on_shaft(grip, angle, dist):
    a = math.radians(angle)
    return grip[0] + math.cos(a) * dist - 1, grip[1] - math.sin(a) * dist - 1


# 1コマの骨組み。head/torso は立ち姿からのずれ、grip は柄尻、near/far は柄尻から手までの距離
FRAMES = [
    # 構え：体の前で両手に握る
    dict(head=(0, 0), torso=(0, 0), grip=(6, 40), angle=40, near=4, far=10, length=18),
    # 振りかぶり：腕ごと頭の上へ
    dict(head=(0, 1), torso=(0, 0), grip=(20, 14), angle=150, near=1, far=5, length=13, up=True),
    # 振り下ろし
    dict(head=(1, 0), torso=(1, 0), grip=(17, 25), angle=72, near=1, far=5, length=13, up=True),
    # 打ち込み：腰を落として先を地面へ
    dict(head=(2, 3), torso=(1, 2), crouch=True, grip=(8, 36), angle=-20, near=1, far=6, length=13, burst=1),
    # 食い込んだまま、かけらが飛ぶ
    dict(head=(2, 2), torso=(1, 2), crouch=True, grip=(8, 36), angle=-20, near=1, far=6, length=13, burst=2),
    # 引き抜いて構えへ戻る
    dict(head=(1, 1), torso=(0, 1), grip=(6, 38), angle=14, near=3, far=8, length=16),
]


def swoosh(im):
    """振り下ろした軌跡。頭の上から先が当たった所まで、細い三日月"""
    for y in range(H):
        for x in range(W):
            dx, dy = x - 9, 31 - y
            deg = math.degrees(math.atan2(dy, dx))
            r = math.hypot(dx, dy)
            if -8 <= deg <= 82 and 15.8 - 3.2 * (1 - abs(deg - 25) / 60) <= r <= 16.2:
                if im.getpixel((x, y))[3] == 0:
                    put(im, x, y, (255, 250, 232, 225 if deg < 35 else 130))


def burst(im, step):
    """先が当たった所（18, 44）の火花と、跳ねる土のかけら"""
    if step == 1:
        for x, y in ((14, 42), (13, 41), (22, 42), (23, 41), (12, 43), (24, 43)):
            put(im, x, y, rgba(PALETTE["Y"]))
        for x, y in ((15, 43), (21, 43), (14, 43), (22, 43)):
            put(im, x, y, rgba(PALETTE["W"]))
        return
    chips = {}
    for x, y, c in ((23, 33, "D"), (24, 33, "d"), (24, 40, "D"), (24, 41, "d"), (20, 34, "Y")):
        chips[x, y] = PALETTE[c]
    outlined(im, chips)


def frame(f, level):
    im = Image.new("RGBA", (W, H))
    legs = art(CROUCH if f.get("crouch") else LEGS)
    torso, head = art(TORSO), art(HEAD)
    base_torso = FEET - len(art(LEGS)) - len(torso)
    tx, ty = f["torso"][0], f["torso"][1] + base_torso
    hx, hy = f["head"][0], f["head"][1] + base_torso - len(head) + 1
    grip, angle = f["grip"], f["angle"]
    near, far = on_shaft(grip, angle, f["near"]), on_shaft(grip, angle, f["far"])

    def arm(shoulder, hand, shade):
        sag = 0 if f.get("up") else 1
        mid = ((shoulder[0] + hand[0]) / 2, (shoulder[1] + hand[1]) / 2 + sag)
        limb(im, shoulder, mid, hand, shade)

    def hold():
        pick(im, grip, angle, f["length"], level)
        arm((tx + 12, ty + 2), far, True)
        arm((tx + (11 if f.get("up") else 4), ty + 2), near, False)

    stamp(im, legs, 0, FEET - len(legs))
    stamp(im, torso, tx, ty)
    if f.get("up"):
        hold()  # 上げた腕は頭の向こう側
    stamp(im, head, hx, hy)
    if not f.get("up"):
        hold()
    if f.get("burst") == 1:
        swoosh(im)
    if f.get("burst"):
        burst(im, f["burst"])
    return im


if __name__ == "__main__":
    sheet = Image.new("RGBA", (W * len(FRAMES), H * len(HEADS)))
    for level in range(len(HEADS)):
        for i, f in enumerate(FRAMES):
            sheet.paste(frame(f, level), (i * W, level * H))
    sheet.save(ROOT / "public/sprites/miner-dig.png")
