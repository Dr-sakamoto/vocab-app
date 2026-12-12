# Vocab App

英単語の日本語訳を**記述式**で答える暗記アプリ。完全一致で拾えない表記ゆれは
AI（Gemini）が判定するため、選択式より「思い出す」負荷を保ったまま学習できる。

**アプリ: https://vocab-app-orcin-nine.vercel.app**

- 10問を一枚の小テストとして出す。上から順に打って Enter で次の設問へ送るだけ
- 採点は回答の確定ごとに裏で走り、次の設問を打つ時間と並走する（待ち時間がループから消える）
- 正誤は設問ごとに採点が返り次第、回答欄の枠色と◯✕でその場に見せる（随時採点）
- 1回答の判定は `/api/check` の1往復で確定する（完全一致 → 形態素解析＋同義語 → AI判定）
- 10問の区切りで結果発表（`/result`）へ移り、間違えた問題だけを読み返して次のセットへ
- 出題プールは定着ドーナツの分布（平均Lvと未正解の割合）が条件を満たしたときに解放される
- 進捗は localStorage 保存。メール+パスワードでログインすると Supabase へクラウド同期

詳しい方針は [`CLAUDE.md`](./CLAUDE.md)、収益化計画は
[`MONETIZATION.md`](./MONETIZATION.md) を参照。

## 姉妹アプリ

瞬間英作文（日本語→英文・英文→和訳をAIが添削採点し、文法の弱点から出題する）は
別リポジトリ [Flash-English-Sentence](https://github.com/Dr-sakamoto/Flash-English-Sentence)
にある。デザイントークン・AI判定の作法・分散学習の間隔はこのリポジトリから流用している。

## 開発

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # tests/ を実行
npm run lint
npm run build
```

### 環境変数

| 変数 | 用途 |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase プロジェクト URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase 公開鍵 |
| `GEMINI_API_KEY` | AI判定（`/api/check` のフォールバック）。**サーバー側のみ**。未設定でも形態素解析による判定だけで動作する |
| `SUPABASE_SERVICE_ROLE_KEY` | AI判定の結果を語×回答ごとに集計する（`ai_answer_verdicts`）。**サーバー側のみ**。未設定なら集計しないだけで採点は変わらない |
|  | YouTube 拡張機能の端末間同期（`/api/sync`・`extension_sync`）にも使う。未設定なら同期だけが 503 を返す |

### DBスキーマ

スキーマの唯一の情報源は [`supabase/migrations/`](./supabase/migrations)。
SQL Editor に手で貼るのではなく、必ずマイグレーションを足して適用する。

```bash
npx supabase@latest login
npx supabase@latest link --project-ref <プロジェクトref>

npx supabase@latest migration new add_something   # 新しい .sql を作る
npx supabase@latest migration list                # ローカルと本番の差分を見る
npx supabase@latest db push                       # 未適用分を本番へ適用
```

**列を足すコードをマージしたら、同じタイミングで `db push` すること。**
コードだけ先に出るとクライアントが存在しない列を要求し、同期が失敗する
（実際に8/20〜8/27、`rejected_answers` の適用漏れで同期が止まった）。

### AIが認めた回答の確認

正解データ（`lib/vocab/`）に足す候補は、SQL Editor で次のように引ける。
人が確認してから `answers` に追加する。

```sql
select word_id, answer, hits, last_seen
from ai_answer_verdicts
where approved
order by hits desc
limit 100;
```
