-- YouTube 拡張機能（youtube-vocab-extension）の端末間同期の置き場。
--
-- ログインの代わりに、端末が作る「同期コード」を合言葉にする
-- （lib/extensionSync.ts）。同じコードを入れた端末どうしが習得記録
-- （語のIDごとの正誤の回数）を共有する。字幕の文は置かない。
--
-- コードそのものは持たず、SHA-256 を主キーにする。書き込みはサーバー
-- （SUPABASE_SERVICE_ROLE_KEY を持つ /api/sync）だけが行い、RLS を
-- 有効にしたうえでポリシーを置かないので anon / authenticated からは
-- 読み書きできない。
create table if not exists extension_sync (
  code_hash  text        primary key,
  word_stats jsonb       not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table extension_sync enable row level security;
