# 絵の方向性（ボードから抜き出した共通点）

Pinterest の2つのボード（fantasy-ui 16枚・vocabmine 24枚、リンクは `docs/ART_REFERENCES.md`）を
並べて見て、作品をまたいで繰り返し出てくる性質を抜き出したもの。個々の作品をまねるためではなく、
VocabMine の絵（`sprites.project.json` の枠）を描くときに「何を守れば、ボードの空気になるか」の物差しにする。

- 対象は**絵だけ**（キャラ・ツルハシ・鉱石・標本・地面・建物・アイコン）。UI の色やレイアウトには当てはめない
- 特定のゲームの絵・キャラ・ロゴを写さない。共通点（性質）だけを借りる
- 新しいキャラ・物語・世界設定を足す話ではない（本アプリのスコープ外）。いまある枠の絵の質を上げるためのもの

## 共通点

### A. 制限が様式になる
数色の濃淡と差し色1つで描き、グラデーションの代わりにディザ（市松の点）や網点で中間の色を作る。
質感は「点の粗さ」で出る（Game Boy 風の緑4階調、リソグラフ風の2〜3色刷り、1ビットの白黒）。

→ VocabMine では
- 1つの絵は**素材ごとに3〜4段の濃淡**＋**差し色1つ**まで。差し色はその絵の主役（鉱石の結晶、ヘルメットのランプ）だけに使う
- 地層（地面の16×16）は、層ごとに決めた4段の濃淡だけで描き、中間はディザで作る
- 24×24 以下の小さい絵の中にはディザを入れない（つぶれて汚れに見える）。ディザは地面のような広い面だけ

### B. シルエットで読める
黒く塗りつぶしても何か分かる形をしている。輪郭は太く、小さく縮めても読める。
輪郭線は真っ黒ではなく、その面の色をうんと暗くした色にしていることが多い。

→ VocabMine では
- 標本50種は**色を抜いても形で区別できる**ことを目標にする。形は実物の晶癖（六角柱・立方体・針状・ぶどう状・板状・塊状）から取る
- 図鑑の未入手は、その形のシルエットで見せられるようにしておく（形が描き分けられていれば成り立つ）
- 輪郭は外側を一番暗い色、内側の線はその面の暗い色にする（いまの描き方＝外周だけ濃い線を守る）

### C. かわいいと不気味のあいだ
丸くてかわいいのに、どこか一か所がずれている（目が1つ多い、体の比率が変、物に唇がある）。
整いすぎていない「くせ」が記憶に残る。

→ VocabMine では（いまある絵の中で）
- 炭鉱夫は団子鼻・太い眉・口ひげという「くせ」がすでにある。顔のパーツを小さく整えすぎない
- 建物は左右対称にしすぎない。傾いた煙突、つぎはぎの板など、使い込まれた跡を1つ入れる
- 鉱物には顔を付けない（標本は実在の鉱物として描く）

### D. 集めた一覧そのものが絵になる
アイコンがずらりと並んだ画面、キャラ一覧のシート、タロットの揃い。1つずつより、**並んだときに気持ちいい**。
並んで気持ちいいのは、大きさ・光の向き・枠・余白が全部そろっているから。

→ VocabMine では
- 同じグループの絵は、**大きさ・光の向き（左上から）・接地の位置（下端から同じ高さ）**をそろえる
- 1枚描いたら、同じグループの描いた分と並べて確かめる（エディタでグループ単位に並べて見る）
- 資源鉱石（★1〜★5）は、星が上がるほど形が複雑に、光る点が多くなるように段階をつける

### E. 額縁・カード・箱で「物」として見せる
飾り枠、カード、ゲームの箱、ポスター。絵がそのまま置かれず、**物として手に取れる形**で出てくる。

→ VocabMine では
- 標本の絵は「台座に載った標本」として描くことを検討する（全50種で台座を共通にすると、D の一覧の気持ちよさにも効く）
- これは絵の中の話で、出題中に札やモーダルを足すことではない

### F. 斜め上から見る箱庭／真横の断面
地上は斜め上から見下ろす小さな箱庭（アイソメ・見下ろし）。地下は真横から切った断面。

→ VocabMine では
- 地上（集落の建物）は斜め上から見たアイソメ。線は 2:1（横2・縦1）の階段でそろえる
- 地下（坑道の地面・鉱石）は真横から見た断面。斜めから見た絵を混ぜない
- 見る角度は場所で1つに決め、同じ場所の絵では混ぜない

### G. 暗闇の中で一点だけ光る
暗い背景の中で、松明・魔法陣・クッキーのような一点だけが明るい。視線がそこに集まる。

→ VocabMine では
- 地下は深いほど暗くなる。その中で**鉱石の結晶だけが明るい**ように、結晶にいちばん明るい色（ハイライト）を集める
- 地面の絵には一番明るい色を使わない（鉱石の光を食わないように）

## 描いた絵の検収
1枚描いたら次を確かめる。

1. 黒く塗りつぶしても何の絵か分かる（B）
2. 素材ごとの濃淡は4段まで、差し色は1つまで（A）
3. 同じグループの絵と並べて、大きさ・光の向き・接地がそろっている（D）
4. いちばん明るい色が、その絵の主役にある（G）
5. 等倍（実際の表示サイズ）で見て読める。拡大して見ただけで済ませない

## 集めた資料

### 描き方の基本
- Lospec「Pixel Art Outlines」— 輪郭の付け方（形を描いてから輪郭を足す）: https://lospec.com/articles/pixel-art-outlines
- Lospec「Pixel Art Outlines Part 2: Using Color」— 色付きの輪郭: https://lospec.com/articles/pixel-art-outlines-part-2-using-color
- Slynyrd Pixelblog 47「Tiny Pixels」— 小さい絵の描き方: https://www.slynyrd.com/blog/2023/11/26/pixelblog-47-tiny-pixels
- Saint11（Pedro Medeiros）の解説一覧: https://medium.com/@saintjust/how-to-start-making-pixel-art-2d1e31a5ceab

### A. 少ない色とディザ
- Lospec のパレット（ディザ向け）: https://lospec.com/palette-list/tag/dithering
- Lospec のパレット（1ビット）: https://lospec.com/palette-list/tag/1%20bit
- Lospec「2 bit grayscale」: https://lospec.com/palette-list/2-bit-grayscale

### B・G. 鉱石・標本
- Mindat（鉱物の写真と晶癖。標本の形と色の出どころ）: https://www.mindat.org/
- Mindat の色から写真を探すページ: https://www.mindat.org/photo_colour_explore.php
- Slynyrd Pixelblog 13「Rocks」— 岩の描き方: https://slynyrd.com/blog/2019/1/22/pixelblog-13-rocks

### C. くせのあるキャラ
- Hylics（粘土で作ってドット絵に落とした作品）の振り返り: https://www.pcgamer.com/uk/remembering-hylics-the-surreal-art-rpg
- Kill Screen「The material world of Mason Lindroth」: https://killscreen.com/material-world-mason-lindroth/
- Moebius の線と平塗り: https://www.creativebloq.com/illustration/how-moebius-revolutionised-comic-art-21514203
- EarthBound の絵（輪郭に真っ黒でなく濃い茶色を使う話など）: https://www.vg-resource.com/archive/index.php/thread-33997.html

### D. 集める一覧
- Cookie Clicker のアイコンは1枚の大きなシートから 48×48 を切り出している: https://tcrf.net/Cookie_Clicker/Unused_Graphics
- 未入手をシルエットで見せる図鑑の例（Starbound）: https://www.starbounder.org/Collection
- 「How to Make Catchy Collectibles」: https://www.gamedeveloper.com/design/how-to-make-catchy-collectibles

### F. アイソメの建物
- Slynyrd Pixelblog 41「Isometric Pixel Art」: https://www.slynyrd.com/blog/2022/11/28/pixelblog-41-isometric-pixel-art
- Slynyrd Pixelblog 54「More Isometric Pixels」: https://www.slynyrd.com/blog/2025/1/23/pixelblog-54-isometric-pixel-art
- Pixel Parmesan「Fundamentals of Isometric Pixel Art」: https://pixelparmesan.com/fundamentals-of-isometric-pixel-art/
