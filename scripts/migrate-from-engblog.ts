/**
 * migrate-from-engblog.ts
 * 一次性迁移脚本：将 engblog-reader 的 blog.db 导入 subway_english 的 subway.sqlite
 *
 * 用法（在 subway_english 项目根目录）：
 *   tsx scripts/migrate-from-engblog.ts --src /path/to/blog.db [--dst /path/to/subway.sqlite]
 *
 * 默认 dst 为 ./data/subway.sqlite
 *
 * 安全：已存在相同 url 的文章跳过；事务写入，失败自动回滚；不删除任何已有数据。
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';

// ── 参数解析 ───────────────────────────────────────────────
function parseArgs(): { src: string; dst: string } {
  const args = process.argv.slice(2);
  let src = '';
  let dst = path.resolve('./data/subway.sqlite');
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--src' && args[i + 1]) src = path.resolve(args[++i]);
    if (args[i] === '--dst' && args[i + 1]) dst = path.resolve(args[++i]);
  }
  return { src, dst };
}

// ── Markdown => HTML（覆盖技术博客常见格式）───────────────
function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function inlineFmt(s: string): string {
  s = s.replace(/`([^`]+)`/g, (_: string, c: string) => `<code>${escHtml(c)}</code>`);
  s = s.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__(.+?)__/g, '<strong>$1</strong>');
  s = s.replace(/\*(.+?)\*/g, '<em>$1</em>');
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img alt="$1" src="$2" style="max-width:100%">');
  return s;
}

function mdToHtml(md: string): string {
  const lines = md.split('\n');
  const out: string[] = [];
  let inCode = false, codeLang = '', codeLines: string[] = [];
  let inUl = false, inOl = false, inBq = false;

  const closeList = () => {
    if (inUl) { out.push('</ul>'); inUl = false; }
    if (inOl) { out.push('</ol>'); inOl = false; }
  };
  const closeBq = () => { if (inBq) { out.push('</blockquote>'); inBq = false; } };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const fenceM = line.match(/^```(\w*)$/);
    if (fenceM) {
      if (!inCode) {
        closeList(); closeBq();
        inCode = true; codeLang = fenceM[1] || ''; codeLines = [];
      } else {
        inCode = false;
        const la = codeLang ? ` class="language-${escHtml(codeLang)}"` : '';
        out.push(`<pre><code${la}>${escHtml(codeLines.join('\n'))}</code></pre>`);
      }
      continue;
    }
    if (inCode) { codeLines.push(rawLine); continue; }
    if (!line.trim()) { closeList(); closeBq(); continue; }
    if (/^(\-{3,}|\*{3,}|_{3,})$/.test(line.trim())) { closeList(); closeBq(); out.push('<hr>'); continue; }
    const hm = line.match(/^(#{1,6})\s+(.+)$/);
    if (hm) {
      closeList(); closeBq();
      out.push(`<h${hm[1].length}>${inlineFmt(escHtml(hm[2]))}</h${hm[1].length}>`);
      continue;
    }
    if (line.startsWith('> ')) {
      closeList();
      if (!inBq) { out.push('<blockquote>'); inBq = true; }
      out.push(`<p>${inlineFmt(escHtml(line.slice(2)))}</p>`);
      continue;
    }
    if (inBq) closeBq();
    const ulm = line.match(/^\s*[-*+]\s+(.+)$/);
    if (ulm) { if (!inUl) { closeList(); out.push('<ul>'); inUl = true; } out.push(`<li>${inlineFmt(escHtml(ulm[1]))}</li>`); continue; }
    const olm = line.match(/^\d+\.\s+(.+)$/);
    if (olm) { if (!inOl) { closeList(); out.push('<ol>'); inOl = true; } out.push(`<li>${inlineFmt(escHtml(olm[1]))}</li>`); continue; }
    closeList();
    out.push(`<p>${inlineFmt(escHtml(line))}</p>`);
  }
  if (inCode) { const la = codeLang ? ` class="language-${escHtml(codeLang)}"` : ''; out.push(`<pre><code${la}>${escHtml(codeLines.join('\n'))}</code></pre>`); }
  closeList(); closeBq();
  return out.join('\n');
}

function mdToText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, '').replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '').replace(/\*\*\*(.+?)\*\*\*/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1')
    .replace(/^[-*+]\s+/gm, '').replace(/^\d+\.\s+/gm, '').replace(/^>\s+/gm, '')
    .replace(/\n{3,}/g, '\n\n').trim();
}

// ── 主流程 ─────────────────────────────────────────────────
function main(): void {
  const { src, dst } = parseArgs();
  if (!src) { console.error('用法: tsx scripts/migrate-from-engblog.ts --src /path/to/blog.db'); process.exit(1); }
  if (!existsSync(src)) { console.error(`❌ 源文件不存在: ${src}`); process.exit(1); }

  console.log(`\n🔄 开始迁移\n   源库: ${src}\n   目标库: ${dst}`);
  mkdirSync(path.dirname(dst), { recursive: true });

  const srcDb = new DatabaseSync(src, { open: true } as any);
  const dstDb = new DatabaseSync(dst);
  dstDb.exec('PRAGMA journal_mode = WAL;');

  dstDb.exec(`
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      url TEXT UNIQUE NOT NULL, title TEXT NOT NULL DEFAULT '',
      author TEXT, published_at TEXT, cover_url TEXT,
      content_html TEXT NOT NULL DEFAULT '', content_text TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS annotations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target_type TEXT NOT NULL, article_id INTEGER, video_id INTEGER,
      quote TEXT NOT NULL,
      context_before TEXT NOT NULL DEFAULT '', context_after TEXT NOT NULL DEFAULT '',
      position_ref TEXT NOT NULL DEFAULT '{}', translation TEXT, note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_annotations_target ON annotations(target_type, article_id);
  `);

  const dstCols = new Set((dstDb.prepare('PRAGMA table_info(articles)').all() as any[]).map((r: any) => r.name));
  if (!dstCols.has('content_md')) { dstDb.exec("ALTER TABLE articles ADD COLUMN content_md TEXT NOT NULL DEFAULT ''"); console.log('✅ 新增列: content_md'); }
  if (!dstCols.has('read_progress')) { dstDb.exec('ALTER TABLE articles ADD COLUMN read_progress REAL NOT NULL DEFAULT 0'); console.log('✅ 新增列: read_progress'); }

  const srcArticles = srcDb.prepare('SELECT * FROM articles ORDER BY id').all() as any[];
  const srcHighlights = srcDb.prepare('SELECT * FROM highlights ORDER BY id').all() as any[];
  console.log(`\n📄 发现 ${srcArticles.length} 篇文章，🖍 发现 ${srcHighlights.length} 条划线`);

  const insArt = dstDb.prepare(`
    INSERT OR IGNORE INTO articles (url,title,author,content_html,content_text,content_md,read_progress,created_at,updated_at)
    VALUES (@url,@title,@author,@content_html,@content_text,@content_md,@read_progress,@created_at,@updated_at)
  `);
  const getByUrl = dstDb.prepare('SELECT id FROM articles WHERE url = ?');
  const lastRowId = dstDb.prepare('SELECT last_insert_rowid() as id');
  const insAnno = dstDb.prepare(`
    INSERT INTO annotations (target_type,article_id,quote,context_before,context_after,position_ref,note,created_at)
    VALUES ('article',@article_id,@quote,'','',@position_ref,@note,@created_at)
  `);

  let artOk = 0, artSkip = 0, hlOk = 0;
  const idMap = new Map<number, number>();
  const toIso = (ts: number | null): string =>
    ts ? new Date(ts * 1000).toISOString().replace('T', ' ').slice(0, 19)
       : new Date().toISOString().replace('T', ' ').slice(0, 19);

  dstDb.exec('BEGIN');
  try {
    for (const art of srcArticles) {
      const url = (art.source_url || '').trim() || `migrated://engblog/${art.id}`;
      const md  = art.content || '';
      const r   = insArt.run({ url, title: art.title || '未命名文章', author: null,
                               content_html: mdToHtml(md), content_text: mdToText(md),
                               content_md: md, read_progress: art.scroll ?? 0,
                               created_at: toIso(art.created_at), updated_at: toIso(art.updated_at) });
      if ((r as any).changes === 0) {
        const ex = getByUrl.get(url) as { id: number } | undefined;
        if (ex) idMap.set(art.id, ex.id);
        artSkip++;
      } else {
        idMap.set(art.id, ((lastRowId.get() as any) as { id: number }).id);
        artOk++;
      }
    }
    for (const hl of srcHighlights) {
      const dstId = idMap.get(hl.article_id);
      if (!dstId) continue;
      const posRef = JSON.stringify({ start: hl.start_offset ?? 0, end: hl.end_offset ?? 0, kind: hl.kind || 'hl', color: hl.color || '' });
      const note   = [hl.note, hl.content].filter(Boolean).join('\n---\n') || null;
      insAnno.run({ article_id: dstId, quote: hl.text || '', position_ref: posRef, note, created_at: toIso(hl.created_at) });
      hlOk++;
    }
    dstDb.exec('COMMIT');
  } catch (e) {
    dstDb.exec('ROLLBACK');
    throw e;
  }

  console.log(`\n🎉 迁移完成！\n   文章: 新增 ${artOk} 篇，跳过 ${artSkip} 篇\n   划线: 新增 ${hlOk} 条\n   目标库: ${dst}`);
  srcDb.close(); dstDb.close();
}

main();
