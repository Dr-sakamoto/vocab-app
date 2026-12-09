# 絵の方向性（vocabmine ボードの分析）

Pinterest の vocabmine ボード（49枚、リンクは `docs/ART_REFERENCES.md`）は、
**アメリカのインディーゲームの雰囲気**を伝えるために集めたもの。いくつもの角度から見て共通点を抜き出し、
VocabMine の絵（`sprites.project.json` の枠）を描くときの物差しにする。

- 対象は**絵だけ**（キャラ・ツルハシ・鉱石・標本・地面・建物・アイコン）。UI の色やレイアウトには当てはめない
- 特定のゲームの絵・キャラ・ロゴを写さない。性質だけを借りる
- 新しいキャラ・物語・世界設定を足す話ではない。いまある枠の絵の質を上げるためのもの
- ボードに保存したピンだけを見る（Pinterest のおすすめは数えない）。fantasy-ui ボードは参考から外した

## 0. 目指す雰囲気：アメリカのインディーゲーム
ボードの中心には EarthBound と、その流れをくむアメリカのインディーゲーム（Undertale・Hylics など）があり、
そのまわりをアメリカのカートゥーン（Adventure Time・Rick and Morty）、80〜90年代のアメリカの
家庭用パソコンのゲームとアーケード（Ultima・SimCity・Atari・ピンボール）、手作りの印刷物やフィギュアが囲んでいる。

ひとことで言うと、**「懐かしいゲームの形を、アメリカの日常とカートゥーンの感覚で、作り手の手触りが残るように作り直したもの」**。
次の6つでできている。

| 性質 | 中身 | ボードの例 |
|---|---|---|
| ちょっと変な日常 | 剣と魔法の世界でなく、家・町・バー・シェルターのような身近な場所。身近な物が少し変になる | EarthBound の町、Undertale の食卓とバー、60 Seconds のシェルター |
| 真顔のユーモア | キャラは大げさに笑わない。不条理を説明せず淡々と見せる | Undertale、Standard Boy、Rick and Morty |
| 手作りの手触り | 作り手の手が見える。粘土、手描きの線、網点、ステッカー。整えすぎない | Hylics、網点のステッカー、リソグラフのポスター |
| やさしさと不穏の同居 | かわいいのに少し怖い、終末なのに笑える | 60 Seconds、Fallout のカートリッジ、Moebius |
| 80〜90年代のアメリカの遊び場 | ピンボール、アーケード、箱入りのパソコンのゲーム | ピンボール台3枚、Ultima・SimCity の箱、Atari |
| しくみが見える楽しさ | 数字が増える、町が育つ、一覧が埋まる | Cookie Clicker、SimCity、Clash of Clans |

避けるもの：中世ファンタジーの重厚さ（fantasy-ui を外した理由）、アニメ調のきれいな顔、
つるつるに磨いたスマホゲームの見た目、説明の多い親切すぎる絵。

## 1. 数で見る

### ピンの内訳（1枚に複数つくことがある）
| 見方 | 内訳 |
|---|---|
| 描き方 | ドット絵 18 ／ カートゥーン 5 ／ 3D・粘土・フィギュア 6 ／ 網点・ステッカー・印刷 5 ／ ゲームの箱・表紙・ポスター 11 |
| 見る角度 | 見下ろしの町・室内 7 ／ アイソメの箱庭 5 ／ 真横の断面 6 ／ 室内を切って見せる 6 |
| 遊びの種類 | 経営・街づくり 8 ／ RPG 5 ／ 収集・放置 5 ／ ピンボール 3 ／ 採掘 2 ／ 洞窟の地形 2 |
| キャラ | くせのあるキャラ 8 ／ 大勢を並べた絵 5 |

### 色（49枚の平均）
- 鮮やかさは中くらい（彩度 0.40）、明るさも中くらい（明度 0.54）。暗い絵は7枚だけ
- 色みの割合は **赤〜橙 37%**、**青緑 23%**、緑 16%、黄 15%。純粋な青と紫は合わせて 9%
- 1枚に効いている色はおおむね16色前後

→ **暖色（土・木・肌・炎）と青緑の組み合わせ**が土台。青と紫は夜の町と結晶の洞窟くらいにしか出てこない。

## 2. 角度ごとの分析

### ① 遊びの種類：ボードはアプリの層と1対1で対応している
| アプリの層 | ボードの中の参考 |
|---|---|
| 坑道（掘る） | 横から見た採掘（Terraria・Minecraft）、洞窟の地形、結晶の光る洞窟 |
| 集落（建てる・強化する） | 街づくり・経営（SimCity・Clash of Clans・動物園の経営）、EarthBound の町 |
| 図鑑（集める） | Cookie Clicker のアップグレード一覧、未入手がシルエットのアイコン表、Hylics のキャラ一覧 |
| 大当たり・予告・確変 | ピンボール台3枚（光・得点・にぎやかさ） |
| 炭鉱夫 | EarthBound・Undertale の頭の大きい子ども、Punch Club のドット絵の人物 |

ボードは「好きな絵」の寄せ集めではなく、アプリのそれぞれの層の手本が1〜数枚ずつ入っている。
層ごとに、どのピンを手本にするかを決めて描ける。

### ② 見る角度：場所ごとに1つ
- 地上は**斜め上から見下ろす**（見下ろしの町 7、アイソメ 5）
- 地下は**真横から切った断面**（Terraria、洞窟の地形）
- 部屋の中は**壁を1枚はがして見せる**（60 Seconds のシェルター、Undertale の食卓）

坑道の断面は「シェルターを横から切って中を見せる」絵と同じ考え方で、地面の中に暮らしの気配（足場・灯り・道具）が見えると楽しい。

### ③ 描き方：ドット絵が軸、ほかの技法は「手触り」として借りる
ドット絵が最多（18）だが、3D のフィギュア、粘土、網点のステッカー、印刷物も多い。
共通しているのは**触れそうな物っぽさ**（ぷっくりした立体、紙に刷った網点、プラスチックの光沢）。

→ ドット絵の中で、ハイライトを1点強く入れて「ぷっくり」させる、広い面に網点状の点を散らして紙っぽくする、など質感として取り込む。

### ④ 色：暖色と青緑、鮮やかすぎない
- 数値どおり、土・木・肌の暖色が面の大部分を占め、青緑が向かいに来る
- 原色をそのまま使わず、少しくすませた鮮やかさ（彩度 0.4 前後）
- 青・紫は特別な場面（夜・結晶）だけ。ピンボールのような暗い背景に強い光は、大当たりの瞬間の手本

### ⑤ キャラ：頭が大きく、真顔で、どこか変
EarthBound・Undertale の子ども、Standard Boy、The Tanyas、ウサギのフィギュア、Hylics。
頭が大きく、表情は真顔か不機嫌で、目が1つ多い・比率が変などの「くせ」がある。
大勢を並べた絵（Rick and Morty・Adventure Time・Hylics の一覧）では、**全員のシルエットが違う**。

### ⑥ 空気感：明るいのに、少しだけ変
60 Seconds（核シェルターの喜劇）、Undertale、Rick and Morty、Moebius。表面はかわいく明るいが、
少し不穏・少しブラックなユーモアが混ざる。80〜90年代のゲームの箱・家庭用パソコンへの懐かしさも強い（箱・表紙・ポスター 11枚）。

### ⑦ 情報の量：ぎっしり詰まっていて、見るたびに発見がある
ピンボール台、Cookie Clicker のポスター、SimCity、Clash of Clans。画面いっぱいに物が詰まっている。

ただしこれは**フロー状態（出題中は割り込まない）とぶつかる**。にぎやかさは集落・図鑑と、
大当たりの一瞬に寄せる。出題中の坑道は控えめにする。

## 3. 角度をまたいだ共通点（守ること）

### A. 場所ごとに見る角度を1つに決める（②）
- 集落の建物はアイソメ。線は 2:1（横2・縦1）の階段でそろえる
- 坑道の地面・鉱石は真横の断面。斜めから見た絵を混ぜない

### B. 暖色の土台に、青緑と光を置く（④）
- 地面・木・肌は暖色の濃淡で描き、鉱石の結晶や水など見せたいものに青緑や明るい色を置く
- 青・紫は結晶や深い層など特別なところだけに使う

### C. シルエットで読める（⑤・①）
- 黒く塗りつぶしても何か分かる形にする。輪郭は外側を一番暗い色に
- 標本50種は色を抜いても形で区別できるようにする（形は実物の晶癖から取る）。図鑑の未入手をシルエットで見せられる

### D. 並べたときに気持ちいい（①）
- 同じグループの絵は、大きさ・光の向き（左上から）・接地の位置をそろえる
- 資源鉱石（★1〜★5）は星が上がるほど形が複雑に、光る点が多くなるよう段階をつける
- 1枚描いたら、同じグループの描いた分と並べて確かめる

### E. 触れそうな物っぽさ（③）
- ぷっくりした立体感：ハイライトを1点強く入れ、反対側に濃い影を置く
- 小さい絵（24×24 以下）にディザや網点は入れない。広い面（地面）だけ

### F. くせを残す（⑤・⑥）
- 炭鉱夫の団子鼻・太い眉・口ひげを整えすぎない。頭は大きめ、表情は真顔寄り
- 建物は左右対称にしすぎず、使い込んだ跡（傾いた煙突、つぎはぎ）を1つ入れる
- 鉱物には顔を付けない（標本は実在の鉱物として描く）

### G. アメリカの鉱山町にする（0）
- 炭鉱夫の白いヘルメット・オーバーオール・口ひげは、もともとアメリカの働く人の格好。表情は真顔寄りにする
- 集落の建物は、アメリカ西部のゴールドラッシュの鉱山町の作りを借りる：木造で、正面の壁だけ屋根より高く立てて
  看板を掲げる（見せかけの正面）、給水塔、立坑のやぐら。建物の役割（測量所・選鉱場・試掘場・精錬所）は変えない
- 大当たりの光り方は、アメリカのピンボールとアーケードの電飾と得点表示を手本にする

### H. にぎやかさは集落・図鑑・大当たりへ（⑦）
- 集落と図鑑は、絵の中に小さな発見（看板、道具、煙）を詰めてよい
- 出題中の坑道の絵は控えめにし、大当たりの瞬間だけピンボールのように光らせる

## 4. 描いた絵の検収
1. 黒く塗りつぶしても何の絵か分かる（C）
2. その場所の見る角度になっている（A）
3. 同じグループの絵と並べて、大きさ・光の向き・接地がそろっている（D）
4. 一番明るい色が、その絵の主役にある（B）
5. アメリカのインディーゲームの画面に並べて浮かない（真顔・手触り・ちょっと変、がある）（0）
6. 等倍（実際の表示サイズ）で見て読める。拡大して見ただけで済ませない

## 5. 集めた資料

### 描き方の基本
- Lospec「Pixel Art Outlines」: https://lospec.com/articles/pixel-art-outlines
- Lospec「Pixel Art Outlines Part 2: Using Color」: https://lospec.com/articles/pixel-art-outlines-part-2-using-color
- Slynyrd Pixelblog 47「Tiny Pixels」（小さい絵）: https://www.slynyrd.com/blog/2023/11/26/pixelblog-47-tiny-pixels

### 坑道（真横の断面・洞窟）
- Slynyrd Pixelblog 13「Rocks」: https://slynyrd.com/blog/2019/1/22/pixelblog-13-rocks
- 地形タイルのつなぎ目の作り方（RPG Maker）: https://www.rpgmakerweb.com/blog/classic-tutorial-making-an-autotile
- 地形タイルを描く手順（NESdev）: https://nesdev.org/wiki/Drawing_terrain

### 集落（アイソメ・街づくり）
- Slynyrd Pixelblog 41「Isometric Pixel Art」: https://www.slynyrd.com/blog/2022/11/28/pixelblog-41-isometric-pixel-art
- Slynyrd Pixelblog 54「More Isometric Pixels」: https://www.slynyrd.com/blog/2025/1/23/pixelblog-54-isometric-pixel-art
- Pixel Parmesan「Fundamentals of Isometric Pixel Art」: https://pixelparmesan.com/fundamentals-of-isometric-pixel-art/
- SimCity 2000 の絵を描いた人たちと、手描きから立体に移った時代の話: https://en.wikipedia.org/wiki/SimCity_2000

### 鉱石・標本
- Mindat（鉱物の写真と晶癖）: https://www.mindat.org/
- Mindat の色から写真を探すページ: https://www.mindat.org/photo_colour_explore.php

### 図鑑（集める一覧）
- Cookie Clicker のアイコンは1枚の大きなシートから切り出している: https://tcrf.net/Cookie_Clicker/Unused_Graphics
- 未入手をシルエットで見せる図鑑の例（Starbound）: https://www.starbounder.org/Collection
- 「How to Make Catchy Collectibles」: https://www.gamedeveloper.com/design/how-to-make-catchy-collectibles

### 大当たり（ピンボール）
- ピンボールの絵を描いてきた人たち（Kineticist）: https://kineticist.com/post/a-beginners-guide-to-pinball-designers
- バックグラス（台の上の絵）の歴史（Pacific Pinball Museum）: https://atlas.pacificpinball.org/articles/backglass-history

### アメリカのインディーの流れ
- EarthBound がアメリカのインディーゲーム（Undertale・OMORI など）に与えた影響: https://gamerant.com/games-inspired-earthbound/
- Undertale の始まりは EarthBound の改造だった: https://www.gamesradar.com/games/rpg/17-years-after-it-was-released-im-tracing-undertale-and-deltarunes-origins-back-to-toby-foxs-spooky-earthbound-mod

### アメリカの鉱山町（集落の建物）
- 見せかけの正面の建物の特徴（History Colorado）: https://www.historycolorado.org/node/3911
- 鉱山の野営地の建物の移り変わり（テント→丸太小屋→見せかけの正面）: https://ellenbaumler.blogspot.com/2014/06/mining-camp-architecture.html?m=1
- 当時の町並みが残る Bodie（国立公園局）: https://www.nps.gov/places/bodie-historic-district.htm
- Skagway の見せかけの正面の町並み（国立公園局）: https://www.nps.gov/parkhistory/online_books/klgo/hpd1/chap3.htm

### キャラ
- Undertale の絵（簡単なドット絵が想像の余地を残す、という考え方）: https://www.gamedeveloper.com/design/book-excerpt-heartache-and-compassion-in-i-undertale-i-
- EarthBound の絵（輪郭に真っ黒でなく濃い茶色を使う話など）: https://www.vg-resource.com/archive/index.php/thread-33997.html
- Hylics（粘土で作ってドット絵に落とした作品）: https://www.pcgamer.com/uk/remembering-hylics-the-surreal-art-rpg
- Moebius の線と平塗り: https://www.creativebloq.com/illustration/how-moebius-revolutionised-comic-art-21514203
