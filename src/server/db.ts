import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

let db: DatabaseSync | null = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  author TEXT,
  published_at TEXT,
  cover_url TEXT,
  content_html TEXT NOT NULL DEFAULT '',
  content_text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS annotations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_type TEXT NOT NULL,
  article_id INTEGER,
  video_id INTEGER,
  quote TEXT NOT NULL,
  context_before TEXT NOT NULL DEFAULT '',
  context_after TEXT NOT NULL DEFAULT '',
  position_ref TEXT NOT NULL DEFAULT '{}',
  translation TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS videos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bvid TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  cover_url TEXT,
  uploader TEXT,
  duration INTEGER,
  cid INTEGER,
  page INTEGER,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transcript_segments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id INTEGER NOT NULL,
  seq INTEGER NOT NULL,
  start REAL NOT NULL,
  end REAL NOT NULL,
  text_zh TEXT NOT NULL DEFAULT '',
  text_en TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'bilibili_subtitle'
);

CREATE TABLE IF NOT EXISTS video_overview (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id INTEGER NOT NULL,
  seq INTEGER NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  start REAL NOT NULL,
  end REAL NOT NULL,
  summary TEXT NOT NULL DEFAULT '[]',
  key_quotes TEXT NOT NULL DEFAULT '[]',
  source TEXT NOT NULL DEFAULT 'ai',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_type TEXT NOT NULL,
  target_id INTEGER NOT NULL,
  context_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tts_cache (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cache_key TEXT UNIQUE NOT NULL,
  provider TEXT,
  voice TEXT,
  lang TEXT,
  text TEXT,
  audio_path TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS activity_days (
  date TEXT PRIMARY KEY,
  read_seconds INTEGER NOT NULL DEFAULT 0,
  annotation_count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_annotations_target ON annotations(target_type, article_id);
CREATE INDEX IF NOT EXISTS idx_annotations_video ON annotations(target_type, video_id);
CREATE INDEX IF NOT EXISTS idx_segments_video ON transcript_segments(video_id, seq);
CREATE INDEX IF NOT EXISTS idx_overview_video ON video_overview(video_id, seq);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id);
`;

export function initDb(dataDir: string): DatabaseSync {
  mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'subway.sqlite');
  db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);

  // 自动迁移：为 annotations 补充复习列（兼容已有数据库）
  const annCols = new Set(
    (db.prepare('PRAGMA table_info(annotations)').all() as any[]).map((r: any) => r.name),
  );
  if (!annCols.has('review_due')) {
    db.exec("ALTER TABLE annotations ADD COLUMN review_due TEXT");
  }
  if (!annCols.has('review_count')) {
    db.exec('ALTER TABLE annotations ADD COLUMN review_count INTEGER DEFAULT 0');
  }
  if (!annCols.has('tag')) {
    db.exec("ALTER TABLE annotations ADD COLUMN tag TEXT DEFAULT 'General'");
  }
  // 复习列与标签迁移完成后才能建索引
  db.exec('CREATE INDEX IF NOT EXISTS idx_annotations_review ON annotations(review_due);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_annotations_tag ON annotations(tag);');

  // 自动迁移：为 articles 补充 content_md / read_progress（来自 engblog 迁移）
  const artCols = new Set(
    (db.prepare('PRAGMA table_info(articles)').all() as any[]).map((r: any) => r.name),
  );
  if (!artCols.has('content_md')) {
    db.exec("ALTER TABLE articles ADD COLUMN content_md TEXT NOT NULL DEFAULT ''");
  }
  if (!artCols.has('read_progress')) {
    db.exec('ALTER TABLE articles ADD COLUMN read_progress REAL NOT NULL DEFAULT 0');
  }
  if (!artCols.has('finished_at')) {
    db.exec('ALTER TABLE articles ADD COLUMN finished_at TEXT');
  }

  return db;
}

export function getDb(): DatabaseSync {
  if (!db) throw new Error('DB not initialized');
  return db;
}

/** 将 run() 返回的 lastInsertRowid 统一转成 number */
export function lastId(result: { lastInsertRowid: number | bigint }): number {
  return Number(result.lastInsertRowid);
}
