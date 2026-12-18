-- Cloudflare D1 表结构（使用 D1 存储时需要执行一次）
CREATE TABLE IF NOT EXISTS sync_blobs (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
