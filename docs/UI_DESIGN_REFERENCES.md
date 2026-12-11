# UI デザインの参考資料

出題画面・集落・図鑑など **UI（色・レイアウト・質感・動き）** を考えるときの資料集。
絵（ドット絵のキャラ・鉱石）の参考は別: `docs/ART_DIRECTION.md` / `docs/ART_REFERENCES.md`。

- 2026-12 に Web 検索で集めた。**リンク先の中身は本文まで読めていないものがある**（検索結果の要約のみ）。採用前に実物を開いて確かめること
- Pinterest は検索から中身を取得できなかった。下の「Pinterest 検索キーワード」を自分のボードで使う想定
- 既存の方針（`CLAUDE.md`）が優先。下の「当てはめる前の制約」に反する案は採らない

## 1. コンセプトから逆算した UI の物差し
| コアバリュー | UI での意味 | 見る観点 |
|---|---|---|
| フロー状態 | 出題中は割り込みゼロ。彩度のある要素を絞る | 安静時に色を持つ要素の数・動きが入力を止めないか |
| 学習効果 | 記述式＋即時採点が主役 | 回答欄・正解訳の可読性（コントラスト比） |
| 継続性 | 毎日開きたくなる手触り | 進捗が「見える」・集めたくなる |
| パフォーマンス | 軽い | transform と影だけで動かす |

## 2. 世界観（雰囲気）の参考
既存ボード分析では「アメリカのインディーゲーム（EarthBound 系）の、ちょっと変な日常・手作りの手触り・やさしさと不穏」。
UI に写すなら、絵の世界観を **質感・枠・文字・余白** に翻訳する。

- 暖色（土・木・紙）＋青緑が土台、彩度は中くらい。原色をそのまま使わない（`ART_DIRECTION.md` §1）
- 触れそうな物っぽさ（ぷっくり・紙の網点・手描き線）を、枠・ボタン・札の質感として借りる
- 避ける: 中世ファンタジーの重厚な飾り枠、つるつるのスマホゲーム風、説明過多

## 3. 参考リンク
### 3-1. ゲーム UI の考え方
| 資料 | 何が分かるか |
|---|---|
| [Unity: Video game UX and UI basics](https://unity.com/blog/video-game-ui-ux-basics) | 画面の内側（ディジェティック）と外側の UI の違い。HUD・メニュー・フィードバックの基礎 |
| [Pixune: Game UI Design](https://pixune.com/blog/game-ui-design/) | 明快さ・優先順位の原則。HUD は遊びを邪魔せず要点だけ伝える |
| [Medium: UX and UI in game design (HUD, inventory, menus)](https://medium.com/@brdelfino.work/ux-and-ui-in-game-design-exploring-hud-inventory-and-menus-5d8c189deb65) | 認知負荷を抑えた HUD（Diablo）、グリッド型インベントリ（Deus Ex）の例 |
| [Game Developer: Beastieball の UI の視覚言語](https://gamedeveloper.com/art/deep-dive-developing-a-clear-and-consistent-visual-language-in-the-ui-of-beastieball) | 一貫した見た目のルールの作り方（※要・本文確認） |
| [Game Developer: メニューデザインで語る物語](https://gamedeveloper.com/design/thematic-storytelling-through-menu-design) | 世界観をメニューの見た目に溶かす考え方（※要・本文確認） |

### 3-2. ドット絵 UI
| 資料 | 何が分かるか |
|---|---|
| [daisyUI trends: Pixel Art](https://trends.daisyui.com/trend/pixel-art/) | 整数ピクセル・タイル格子に揃える、整数倍だけ拡大する、など Web での再現のコツ |
| [itch.io: Return Devlog 01（ドット絵 UI/GUI）](https://itch.io/devlog/384935/return-devlog-01-creating-effective-pixel-art-uigui.amp) | 低解像度・限られたパレットでの UI 制作の実際 |
| [itch.io: ドット絵 UI アセット一覧](https://itch.io/game-assets/new-and-popular/tag-pixel-art/tag-user-interface) | 枠・ボタン・バーの実物の見本 |

### 3-3. 近い雰囲気の実物（コージー・採掘）
| 資料 | 何が分かるか |
|---|---|
| [Cozy Miners](https://riskyduckdev.itch.io/cozy-miners) | ドット絵の放置採掘。資源が貯まる見せ方 |
| [Smallburg Mine（UI/アセット）](https://almostapixel.itch.io/smallburg-mine) / [Smallburg UI Pack](https://almostapixel.itch.io/smallburg-ui-pack) | パステル寄りのコージー採掘・UI パック |
| [Pixel UI Interface Cozy Style](https://ldcmleo.itch.io/pixel-ui-interface-cozy-style) | コージーなドット絵 UI の見本 |
| [itch.io: cozy × UI タグ](https://itch.io/game-assets/tag-cozy/tag-user-interface) | 一覧で色味・枠の傾向を比べる |

### 3-4. 学習アプリ・集めるゲームの UI
| 資料 | 何が分かるか |
|---|---|
| [UX Planet: UX and Gamification in Duolingo](https://uxplanet.org/ux-and-gamification-in-duolingo-40d55ee09359) | ストリーク・進捗バーなど継続の仕組みの見せ方 |
| [Duolingo: Gamification as Design Language](https://blakecrosley.com/guides/design/duolingo) | ゲーム要素をデザイン言語として一貫させる考え方（※要・本文確認） |
| [論文: When Gamification Spoils Your Learning](https://ar5iv.labs.arxiv.org/html/2203.16175) | ゲーム要素が学習の邪魔になる失敗例。本アプリの「演出は入力を止めない」の裏づけに使える |
| [80.lv: Dorfromantik のミニマルな UI](https://80.lv/articles/how-dorfromantik-expands-its-cozy-world-through-minimalist-design) | 少ない UI で落ち着く世界を作る（夜モードの話もあり） |
| [Stardew Valley UX リデザイン事例](https://contra.com/p/gYOs2F7M-stardew-valley-user-experience-redesign) | 元の配色と窓スタイルを残しつつ使いやすくする方法 |

### 3-5. JRPG の窓（EarthBound 系）
| 資料 | 何が分かるか |
|---|---|
| [Legends of Localization: Window Flavors](https://legendsoflocalization.com/?p=301) | EarthBound（Mother 2）の「窓の色柄を選べる」仕組みの解説 |
| [TechCrunch: 90年代の日本のゲームから UX デザイナーが学べること](https://techcrunch.com/2016/05/28/what-ux-designers-can-learn-from-1990s-japanese-video-games/) | 昔の RPG のメニューが持つ UX の工夫 |
| [Undertale Wiki: Main Menu](https://undertale.wiki/w/Main_Menu) | Undertale のメニューの実物 |

### 3-6. 画像で集める定番サイト（検索では未確認。自分で開いて探す）
- Game UI Database（ゲームの UI スクリーンショットを画面種別・ゲーム別に集めた DB）
- Interface In Game（ゲーム UI のスクリーンショット集）
- itch.io のアセット欄（上記タグで色・枠の傾向を一覧）

## 4. Pinterest 検索キーワード（ボードを足すとき）
vocabmine ボード（絵用）とは別に、UI 用のボードを作ると混ざらない。

- 世界観: `earthbound ui` / `undertale ui` / `hylics ui` / `90s computer game box art` / `risograph poster` / `halftone sticker`
- 枠・窓: `pixel art ui window` / `retro rpg menu` / `cozy game ui` / `pastel pixel ui` / `paper texture ui`
- 採掘・集落: `mining game ui` / `idle game ui` / `isometric village ui` / `cross section cave game`
- 図鑑・収集: `collection book ui game` / `silhouette item grid` / `mineral specimen illustration` / `museum label`
- 演出: `pinball backglass` / `arcade score display` / `gacha rarity frame`
- 配色: `earthy teal palette` / `warm sandstone palette` / `muted retro game palette`

## 5. 当てはめる前の制約（このリポジトリの決まり）
- **UI の色は今のまま**（`ART_REFERENCES.md`）。ボードの色に寄せる案は一度試して元に戻している。色を変える提案は、まず別案として見せる
- 面は純黒にしない・安静時に彩度を持つ要素を絞る・色はコントラスト比で検証する（`app/globals.css` の冒頭、`tests/palette.test.mjs`）
- 出題中に入力を止める演出・モーダル・区切りを足さない。動きは transform と影だけ、石板の高さを変えない
- 4択は補助。見た目で記述式より目立たせない
- モンスター育成・世界観・ストーリーは本アプリのスコープ外

## 6. 次にやると良いこと
1. UI 用の Pinterest ボードを作り、§4 のキーワードで 30〜50 枚保存する
2. 保存したピンから「枠」「札」「文字」「余白」の共通点を `ART_DIRECTION.md` と同じ形式で分析する（絵と UI を分けて書く）
3. §3 の「要・本文確認」の資料を読み、使えるものだけ残す
