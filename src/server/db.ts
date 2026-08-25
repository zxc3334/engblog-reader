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

CREATE TABLE IF NOT EXISTS podcasts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  show_name TEXT NOT NULL DEFAULT '',
  audio_url TEXT NOT NULL,
  cover_url TEXT,
  duration REAL NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS podcast_segments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  podcast_id INTEGER NOT NULL,
  seq INTEGER NOT NULL,
  start REAL NOT NULL,
  end REAL NOT NULL,
  text_en TEXT NOT NULL,
  text_zh TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_annotations_target ON annotations(target_type, article_id);
CREATE INDEX IF NOT EXISTS idx_annotations_video ON annotations(target_type, video_id);
CREATE INDEX IF NOT EXISTS idx_segments_video ON transcript_segments(video_id, seq);
CREATE INDEX IF NOT EXISTS idx_overview_video ON video_overview(video_id, seq);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id);
CREATE TABLE IF NOT EXISTS podcast_overview (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  podcast_id INTEGER UNIQUE NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (podcast_id) REFERENCES podcasts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_podcast_segments ON podcast_segments(podcast_id, seq);
`;

export function initDb(dataDir: string): DatabaseSync {
  mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'subway.sqlite');
  db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);

  // 自动迁移：为 annotations 补充复习列与 podcast_id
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
  if (!annCols.has('podcast_id')) {
    db.exec('ALTER TABLE annotations ADD COLUMN podcast_id INTEGER');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_annotations_review ON annotations(review_due);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_annotations_tag ON annotations(tag);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_annotations_podcast ON annotations(target_type, podcast_id);');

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

  // 自动迁移：为 podcasts 补充收听进度列
  const podCols = new Set(
    (db.prepare('PRAGMA table_info(podcasts)').all() as any[]).map((r: any) => r.name),
  );
  if (!podCols.has('listen_progress')) {
    db.exec('ALTER TABLE podcasts ADD COLUMN listen_progress REAL DEFAULT 0');
  }
  if (!podCols.has('listen_segment_seq')) {
    db.exec('ALTER TABLE podcasts ADD COLUMN listen_segment_seq INTEGER DEFAULT 0');
  }
  if (!podCols.has('finished_at')) {
    db.exec('ALTER TABLE podcasts ADD COLUMN finished_at TEXT');
  }

  // 预置 3 期硅谷外企程序员精选播客（如果播客库为空）
  seedPresetPodcasts(db);

  return db;
}

function seedPresetPodcasts(db: DatabaseSync): void {
  const count = (db.prepare('SELECT COUNT(*) as n FROM podcasts').get() as { n: number }).n;
  if (count > 0) return;

  const episodes = [
    {
      title: 'Syntax.fm: How We Build Modern Web Apps & Architecture Trade-offs',
      show_name: 'Syntax - Tasty Web Development Treats',
      audio_url: 'https://traffic.libsyn.com/syntax/Syntax_FM_780.mp3',
      cover_url: 'https://images.weserv.nl/?url=https://syntax.fm/static/syntax-logo.png&w=200&h=200&fit=cover',
      duration: 180,
      description: '深入探讨现代全栈架构选型、缓存一致性与性能权衡（Latency vs Throughput）。',
      segments: [
        { seq: 0, start: 0.0, end: 4.5, text_en: "Welcome to Syntax! Today we're going to dive deep into modern software architecture.", text_zh: "欢迎收听 Syntax！今天我们将深入探讨现代软件架构设计。" },
        { seq: 1, start: 4.6, end: 9.8, text_en: "When you design a scalable system, the fundamental trade-off is often between latency and throughput.", text_zh: "当你设计一个可扩展系统时，最核心的权衡通常是在延迟与吞吐量之间。" },
        { seq: 2, start: 9.9, end: 16.2, text_en: "A lot of junior engineers try to optimize prematurely before identifying the real bottleneck in the pipeline.", text_zh: "很多初级工程师在尚未定位到流程中的真正瓶颈前，就盲目进行了过早优化。" },
        { seq: 3, start: 16.3, end: 22.5, text_en: "For instance, adding a Redis cache layer can significantly reduce database I/O overhead.", text_zh: "例如，引入 Redis 缓存层可以显著降低数据库的 I/O 开销。" },
        { seq: 4, start: 22.6, end: 29.0, text_en: "However, you immediately introduce cache invalidation challenges and potential race conditions.", text_zh: "然而，你同时也立刻引入了缓存失效难题以及潜在的竞态条件风险。" },
        { seq: 5, start: 29.1, end: 35.8, text_en: "To future-proof the application, we recommend decoupling the background workers from the main API service.", text_zh: "为了让架构面向未来具备良好扩展性，我们建议将后台工作节点与主 API 服务彻底解耦。" }
      ]
    },
    {
      title: 'Silicon Valley Daily Standup & Sprint Planning Drill',
      show_name: 'Engineering Workplace English',
      audio_url: 'https://cdn.freesound.org/previews/573/573381_5674468-lq.mp3',
      cover_url: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=200&h=200&fit=crop',
      duration: 120,
      description: '外企每日敏捷站会最标准表达模版：昨日完成、今日计划、遇到阻塞与会后沟通。',
      segments: [
        { seq: 0, start: 0.0, end: 5.2, text_en: "Good morning team, let's kick off our daily standup meeting.", text_zh: "大家早上好，我们开始今天的敏捷站会吧。" },
        { seq: 1, start: 5.3, end: 11.0, text_en: "Yesterday, I managed to wrap up the pull request for user authentication and session management.", text_zh: "昨天，我顺利完成了用户认证与 Session 管理模块的 PR。" },
        { seq: 2, start: 11.1, end: 17.4, text_en: "I've pushed the commits for review, and I'd really appreciate a second pair of eyes on the security logic.", text_zh: "我已经提交代码等待 Review，非常希望有同事能帮我重点看一眼安全逻辑。" },
        { seq: 3, start: 17.5, end: 24.0, text_en: "Today, I'm going to pick up the ticket regarding the payment gateway webhook integration.", text_zh: "今天，我将接手支付网关 Webhook 回调对接相关的需求。" },
        { seq: 4, start: 24.1, end: 30.5, text_en: "As for blockers, I'm currently blocked by the third-party API sandbox credentials.", text_zh: "至于阻塞点，我目前被第三方 API 沙箱测试账号卡住了。" },
        { seq: 5, start: 30.6, end: 36.0, text_en: "Let's take this offline with the DevOps team so we don't hold up the rest of the group.", text_zh: "这个我们待会儿跟运维团队单聊，就不耽误大家的时间了。" }
      ]
    },
    {
      title: 'System Design Mock: Microservices vs Monolith & Failover',
      show_name: 'Tech Interview Deep Dive',
      audio_url: 'https://cdn.freesound.org/previews/448/448080_9159316-lq.mp3',
      cover_url: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=200&h=200&fit=crop',
      duration: 150,
      description: '高频外企系统设计面试对话：单体 vs 微服务选型、单点故障、容灾与优雅降级。',
      segments: [
        { seq: 0, start: 0.0, end: 6.0, text_en: "In this system design round, how would you prevent single points of failure across the cluster?", text_zh: "在本次系统设计中，你将如何防止集群中出现单点故障（SPOF）？" },
        { seq: 1, start: 6.1, end: 13.5, text_en: "We should deploy our services across multiple availability zones with an automated failover mechanism.", text_zh: "我们应当将服务跨多个可用区进行多活部署，并配置自动化故障转移机制。" },
        { seq: 2, start: 13.6, end: 20.0, text_en: "If the primary database goes down, the standby replica will be promoted immediately with minimal downtime.", text_zh: "一旦主数据库宕机，备用副本将立即被提拔为主库，以实现最小化的停机时间。" },
        { seq: 3, start: 20.1, end: 27.2, text_en: "Under extreme load, we can gracefully degrade non-critical features using circuit breakers.", text_zh: "在极端高并发负载下，我们可以利用熔断器机制对非核心业务进行优雅降级。" },
        { seq: 4, start: 27.3, end: 34.0, text_en: "That makes a lot of sense. What about the eventual consistency vs strong consistency trade-off?", text_zh: "非常有道理。那关于最终一致性与强一致性之间的权衡你如何考虑？" }
      ]
    }
  ];

  const insPod = db.prepare(
    'INSERT INTO podcasts (title, show_name, audio_url, cover_url, duration, description) VALUES (?,?,?,?,?,?)',
  );
  const insSeg = db.prepare(
    'INSERT INTO podcast_segments (podcast_id, seq, start, end, text_en, text_zh) VALUES (?,?,?,?,?,?)',
  );

  episodes.forEach((ep) => {
    const r = insPod.run(ep.title, ep.show_name, ep.audio_url, ep.cover_url, ep.duration, ep.description);
    const podId = Number(r.lastInsertRowid);
    ep.segments.forEach((s) => {
      insSeg.run(podId, s.seq, s.start, s.end, s.text_en, s.text_zh);
    });
  });
}

export function getDb(): DatabaseSync {
  if (!db) throw new Error('DB not initialized');
  return db;
}

/** 将 run() 返回的 lastInsertRowid 统一转成 number */
export function lastId(result: { lastInsertRowid: number | bigint }): number {
  return Number(result.lastInsertRowid);
}
