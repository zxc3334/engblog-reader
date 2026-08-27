import type { FastifyInstance } from 'fastify';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { getDb, lastId } from './db.js';
import {
  getLlmConfig,
  getBilibiliCookie,
  getBilibiliRefreshToken,
  getSettingsPayload,
  applySettings,
  getSetting,
  setSetting,
  deleteSetting,
} from './settings.js';
import { translate, translateSegments, generateOverview, chatReply, explainWord, explainChunk } from './ai.js';
import { extractArticle } from './extract.js';
import {
  resolveBvid,
  getVideoMeta,
  getPlayerData,
  getTranscriptFromUrl,
  getAudioStreamUrl,
  downloadAudio,
  checkLogin,
  generateQrLogin,
  pollQrLogin,
  getNavInfo,
  refreshBilibiliCookie,
  type TranscriptSegment,
} from './bilibili.js';
import { IPA_SYMBOLS, IPA_MINIMAL_PAIRS } from './data/ipa.js';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function ipaAudioUrl(id: string): string | null {
  const file = path.join(process.cwd(), 'static', 'audio', 'ipa', `${id}.mp3`);
  return existsSync(file) ? `/static/audio/ipa/${id}.mp3` : null;
}

export function registerRoutes(app: FastifyInstance): void {
  // ── 健康检查 ──
  app.get('/api/health', async () => ({ ok: true, time: Date.now() }));

  // ── 音标 ──
  app.get('/api/ipa', async () => {
    const symbols = IPA_SYMBOLS.map((s) => ({ ...s, audioUrl: ipaAudioUrl(s.id) }));
    return { symbols, pairs: IPA_MINIMAL_PAIRS, total: symbols.length };
  });

  app.get('/api/ipa/pairs', async () => {
    return { pairs: IPA_MINIMAL_PAIRS, total: IPA_MINIMAL_PAIRS.length };
  });

  app.get('/api/ipa/:id', async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const s = IPA_SYMBOLS.find((x) => x.id === id);
    if (!s) return reply.code(404).send({ error: 'not found' });
    return { ...s, audioUrl: ipaAudioUrl(s.id) };
  });

  // ── 文章 ──
  app.post('/api/articles/import', async (req, reply) => {
    const { url } = req.body as { url?: string };
    if (!url) return reply.code(400).send({ error: '缺少 url' });
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return reply.code(400).send({ error: '无效的 URL' });
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return reply.code(400).send({ error: '仅支持 http/https' });
    }
    if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(parsed.hostname)) {
      return reply.code(400).send({ error: '不支持抓取本机/内网地址' });
    }
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
        redirect: 'follow',
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) return reply.code(502).send({ error: `抓取失败 (${res.status})` });
      const html = await res.text();
      const ex = await extractArticle(html, url);
      const db = getDb();
      const existing = db.prepare('SELECT id FROM articles WHERE url = ?').get(url) as
        | { id: number }
        | undefined;
      if (existing) {
        return { id: existing.id, title: ex.title, imported: false };
      }
      const r = db
        .prepare(
          'INSERT INTO articles (url, title, author, cover_url, content_html, content_text) VALUES (?,?,?,?,?,?)',
        )
        .run(url, ex.title, ex.author, ex.coverUrl, ex.contentHtml, ex.contentText);
      return { id: lastId(r), title: ex.title, imported: true };
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
  });

  app.get('/api/articles', async () => {
    const items = getDb()
      .prepare(
        'SELECT id, url, title, author, cover_url, created_at FROM articles ORDER BY id DESC',
      )
      .all();
    return { items };
  });

  app.get('/api/articles/:id', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const row = getDb().prepare('SELECT * FROM articles WHERE id = ?').get(id) as any;
    if (!row) return reply.code(404).send({ error: 'not found' });
    const annotations = getDb()
      .prepare(
        'SELECT id, quote, context_before, context_after, position_ref, translation, note, created_at, updated_at FROM annotations WHERE target_type = ? AND article_id = ? ORDER BY id DESC',
      )
      .all('article', id);
    return { ...row, annotations };
  });

  app.delete('/api/articles/:id', async (req) => {
    const id = Number((req.params as { id: string }).id);
    const db = getDb();
    db.prepare('DELETE FROM annotations WHERE target_type = ? AND article_id = ?').run('article', id);
    db.prepare('DELETE FROM articles WHERE id = ?').run(id);
    return { ok: true };
  });

  // 阅读进度上报（首次读满时记录 finished_at）
  app.patch('/api/articles/:id/progress', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const { progress } = (req.body ?? {}) as { progress?: number };
    if (typeof progress !== 'number' || progress < 0 || progress > 1) {
      return reply.code(400).send({ error: 'progress 需为 0~1' });
    }
    const db = getDb();
    const row = db.prepare('SELECT id, finished_at FROM articles WHERE id = ?').get(id) as
      | { id: number; finished_at: string | null }
      | undefined;
    if (!row) return reply.code(404).send({ error: 'not found' });
    db.prepare('UPDATE articles SET read_progress = ? WHERE id = ?').run(progress, id);
    let finished = false;
    if (progress >= 0.95 && !row.finished_at) {
      db.prepare("UPDATE articles SET finished_at = datetime('now') WHERE id = ?").run(id);
      finished = true;
    }
    return { ok: true, finished };
  });

  // ── 打卡 / Streak ──
  app.post('/api/activity', async (req, reply) => {
    const { seconds } = (req.body ?? {}) as { seconds?: number };
    if (typeof seconds !== 'number' || seconds <= 0 || seconds > 3600) {
      return reply.code(400).send({ error: 'seconds 不合法' });
    }
    upsertActivity(new Date().toISOString().slice(0, 10), Math.round(seconds), 0);
    return { ok: true };
  });

  // ── 批注 / 词块（文章/视频/播客共用）──
  app.post('/api/annotations', async (req, reply) => {
    const b = req.body as Record<string, any>;
    if (!b.quote) return reply.code(400).send({ error: '缺少 quote' });
    const reviewDue =
      typeof b.reviewDue === 'string' && b.reviewDue
        ? b.reviewDue
        : new Date().toISOString().slice(0, 10);
    const tag = typeof b.tag === 'string' && b.tag.trim() ? b.tag.trim() : 'General';
    const r = getDb()
      .prepare(
        `INSERT INTO annotations
           (target_type, article_id, video_id, podcast_id, quote, context_before, context_after, position_ref, translation, note, review_due, tag)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .run(
        b.targetType, b.articleId ?? null, b.videoId ?? null, b.podcastId ?? null, b.quote,
        b.contextBefore ?? '', b.contextAfter ?? '',
        JSON.stringify(b.positionRef ?? {}), b.translation ?? null,
        b.note ?? null, reviewDue, tag,
      );
    // 当日批注数 +1（Streak 有效日判定的另一维度）
    upsertActivity(new Date().toISOString().slice(0, 10), 0, 1);
    return { id: lastId(r) };
  });

  app.get('/api/annotations', async (req) => {
    const q = req.query as Record<string, string>;
    const db = getDb();
    let sql = 'SELECT * FROM annotations WHERE 1=1';
    const params: any[] = [];

    if (q.articleId) {
      sql += ' AND target_type = ? AND article_id = ?';
      params.push('article', Number(q.articleId));
    } else if (q.videoId) {
      sql += ' AND target_type = ? AND video_id = ?';
      params.push('video', Number(q.videoId));
    } else if (q.podcastId) {
      sql += ' AND target_type = ? AND podcast_id = ?';
      params.push('podcast', Number(q.podcastId));
    }

    if (q.tag && q.tag !== 'All') {
      sql += ' AND tag = ?';
      params.push(q.tag);
    }

    if (q.q && q.q.trim()) {
      const keyword = `%${q.q.trim()}%`;
      sql += ' AND (quote LIKE ? OR translation LIKE ? OR note LIKE ?)';
      params.push(keyword, keyword, keyword);
    }

    sql += ' ORDER BY id DESC LIMIT 300';
    const items = db.prepare(sql).all(...params) as any[];

    // 统计各场景标签数量
    const tagCountsRaw = db.prepare('SELECT tag, COUNT(*) as count FROM annotations GROUP BY tag').all() as { tag: string; count: number }[];
    const tagCounts: Record<string, number> = { All: 0 };
    tagCountsRaw.forEach((r) => {
      const t = r.tag || 'General';
      tagCounts[t] = r.count;
      tagCounts.All += r.count;
    });

    return { items, tagCounts };
  });

  app.patch('/api/annotations/:id', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const row = getDb().prepare('SELECT * FROM annotations WHERE id = ?').get(id) as any;
    if (!row) return reply.code(404).send({ error: 'not found' });
    const b = req.body as Record<string, any>;
    const note = b.note !== undefined ? b.note : row.note;
    const translation = b.translation !== undefined ? b.translation : row.translation;
    const tag = b.tag !== undefined ? b.tag : (row.tag || 'General');
    getDb()
      .prepare("UPDATE annotations SET note = ?, translation = ?, tag = ?, updated_at = datetime('now') WHERE id = ?")
      .run(note, translation, tag, id);
    return { ok: true };
  });

  app.delete('/api/annotations/:id', async (req) => {
    getDb()
      .prepare('DELETE FROM annotations WHERE id = ?')
      .run(Number((req.params as { id: string }).id));
    return { ok: true };
  });

  // ── AI 词块深度解析 ──
  app.post('/api/ai/chunk-explain', async (req, reply) => {
    const b = req.body as { chunk?: string; context?: string };
    if (!b.chunk || !b.chunk.trim()) return reply.code(400).send({ error: '缺少 chunk 参数' });
    try {
      const res = await explainChunk(b.chunk.trim(), b.context);
      return res;
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
  });

  // ── 翻译 ──
  app.post('/api/word', async (req, reply) => {
    const b = req.body as Record<string, any>;
    if (!b.word || !b.sentence) return reply.code(400).send({ error: '缺少 word / sentence' });
    try {
      return await explainWord(String(b.word), String(b.sentence));
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
  });

  app.post('/api/translate', async (req, reply) => {
    const b = req.body as Record<string, any>;
    if (!b.text) return reply.code(400).send({ error: '缺少 text' });
    const targetLang = b.targetLang || getLlmConfig()?.targetLang || '中文';
    try {
      const translation = await translate(b.text, targetLang, b.context);
      return { translation, targetLang };
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
  });

  // ── TTS（浏览器 Web Speech 兜底）──
  app.post('/api/tts', async (req) => {
    void req;
    return {
      ok: true,
      useWebSpeech: true,
      provider: getSetting('tts.provider') || 'web-speech',
    };
  });

  // ── 视频（B 站）──
  app.post('/api/videos/import', async (req, reply) => {
    const { url } = req.body as { url?: string };
    if (!url) return reply.code(400).send({ error: '缺少 url' });
    try {
      const bvid = await resolveBvid(url);
      const meta = await getVideoMeta(bvid);
      const cookie = getBilibiliCookie();
      const db = getDb();

      let videoId: number;
      const existing = db.prepare('SELECT id FROM videos WHERE bvid = ?').get(bvid) as
        | { id: number }
        | undefined;
      if (existing) {
        videoId = existing.id;
        db.prepare(
          "UPDATE videos SET title=?, cover_url=?, uploader=?, duration=?, cid=?, page=?, description=?, updated_at=datetime('now') WHERE id=?",
        ).run(meta.title, meta.cover, meta.uploader, meta.duration, meta.cid, meta.page, meta.description, videoId);
      } else {
        const r = db
          .prepare(
            'INSERT INTO videos (bvid, title, cover_url, uploader, duration, cid, page, description) VALUES (?,?,?,?,?,?,?,?)',
          )
          .run(bvid, meta.title, meta.cover, meta.uploader, meta.duration, meta.cid, meta.page, meta.description);
        videoId = lastId(r);
      }

      const { subtitles, chapters } = await getPlayerData(bvid, meta.cid, cookie);
      let segments: TranscriptSegment[] = [];
      let subtitleUsed = false;
      if (subtitles.length > 0) {
        const zh = subtitles.find((s) => s.lan.startsWith('zh')) || subtitles[0];
        segments = await getTranscriptFromUrl(zh.url);
        subtitleUsed = true;
      }

      db.prepare('DELETE FROM transcript_segments WHERE video_id = ?').run(videoId);
      const ins = db.prepare(
        'INSERT INTO transcript_segments (video_id, seq, start, end, text_zh, text_en, source) VALUES (?,?,?,?,?,?,?)',
      );
      segments.forEach((s, i) =>
        ins.run(videoId, i, s.start, s.end, s.text, '', subtitleUsed ? 'bilibili_subtitle' : 'none'),
      );

      if (chapters.length > 0) {
        db.prepare('DELETE FROM video_overview WHERE video_id = ?').run(videoId);
        const insOv = db.prepare(
          'INSERT INTO video_overview (video_id, seq, title, start, end, summary, key_quotes, source) VALUES (?,?,?,?,?,?,?,?)',
        );
        chapters.forEach((c, i) => insOv.run(videoId, i, c.content, c.from, c.to, '[]', '[]', 'bilibili_chapter'));
      }

      return {
        id: videoId, bvid, title: meta.title,
        segmentCount: segments.length,
        subtitleAvailable: subtitles.length > 0,
        chapterCount: chapters.length,
        hint: subtitles.length === 0 ? '未获取到字幕，可能需要在「设置」中填入 B 站 Cookie' : undefined,
      };
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
  });

  app.get('/api/videos', async () => {
    const items = getDb()
      .prepare('SELECT id, bvid, title, cover_url, uploader, duration, created_at FROM videos ORDER BY id DESC')
      .all();
    return { items };
  });

  app.get('/api/videos/:id', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const v = getDb().prepare('SELECT * FROM videos WHERE id = ?').get(id) as any;
    if (!v) return reply.code(404).send({ error: 'not found' });
    const db = getDb();
    const segments = db
      .prepare('SELECT id, seq, start, end, text_zh, text_en, source FROM transcript_segments WHERE video_id = ? ORDER BY seq')
      .all(id);
    const overview = db
      .prepare('SELECT id, seq, title, start, end, summary, key_quotes, source FROM video_overview WHERE video_id = ? ORDER BY seq')
      .all(id)
      .map((o: any) => ({
        ...o,
        summary: safeJsonArray(o.summary),
        keyQuotes: safeJsonArray(o.key_quotes),
      }));
    const annotations = db
      .prepare(
        'SELECT id, quote, context_before, context_after, position_ref, translation, note, created_at, updated_at FROM annotations WHERE target_type = ? AND video_id = ? ORDER BY id DESC',
      )
      .all('video', id);
    return { ...v, segments, overview, annotations };
  });

  app.post('/api/videos/:id/translate', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const b = req.body as Record<string, any>;
    const targetLang = b.targetLang || '英文';
    const rows = getDb()
      .prepare('SELECT id, text_zh, text_en FROM transcript_segments WHERE video_id = ? ORDER BY seq')
      .all(id) as any[];
    if (rows.length === 0) return reply.code(400).send({ error: '无逐字稿' });
    const pending = rows.filter((r) => !r.text_en);
    try {
      const translations = await translateSegments(
        pending.map((r) => ({ id: r.id, text: r.text_zh })),
        targetLang,
      );
      const up = getDb().prepare('UPDATE transcript_segments SET text_en = ? WHERE id = ?');
      for (const t of translations) up.run(t.text, t.id);
      return { translated: translations.length, total: rows.length, targetLang };
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
  });

  app.post('/api/videos/:id/overview', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const b = req.body as Record<string, any>;
    const countHint = Number(b.countHint) || 6;
    const rows = getDb()
      .prepare('SELECT start, end, text_zh FROM transcript_segments WHERE video_id = ? ORDER BY seq')
      .all(id) as any[];
    if (rows.length === 0) return reply.code(400).send({ error: '无逐字稿' });
    try {
      const chapters = await generateOverview(rows, countHint);
      const db = getDb();
      db.prepare('DELETE FROM video_overview WHERE video_id = ?').run(id);
      const ins = db.prepare(
        'INSERT INTO video_overview (video_id, seq, title, start, end, summary, key_quotes, source) VALUES (?,?,?,?,?,?,?,?)',
      );
      chapters.forEach((c, i) =>
        ins.run(id, i, c.title, c.start, c.end, JSON.stringify(c.summary), JSON.stringify(c.keyQuotes), 'ai'),
      );
      return { chapters: chapters.length };
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
  });

  // ── 播客 / 音频精听（Podcasts）──
  app.get('/api/podcasts', async () => {
    const items = getDb()
      .prepare('SELECT id, title, show_name, audio_url, cover_url, duration, description, created_at FROM podcasts ORDER BY id DESC')
      .all();
    return { items };
  });

  app.get('/api/podcasts/:id', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const p = getDb().prepare('SELECT * FROM podcasts WHERE id = ?').get(id) as any;
    if (!p) return reply.code(404).send({ error: 'not found' });
    const segments = getDb()
      .prepare('SELECT id, seq, start, end, text_en, text_zh FROM podcast_segments WHERE podcast_id = ? ORDER BY seq')
      .all(id);
    const annotations = getDb()
      .prepare(
        'SELECT id, quote, context_before, context_after, position_ref, translation, note, tag, created_at, updated_at FROM annotations WHERE target_type = ? AND podcast_id = ? ORDER BY id DESC',
      )
      .all('podcast', id);
    const ovRow = getDb()
      .prepare('SELECT content FROM podcast_overview WHERE podcast_id = ?')
      .get(id) as { content?: string } | undefined;
    return { ...p, segments, annotations, overview: ovRow?.content ?? null };
  });

  app.post('/api/podcasts/import', async (req, reply) => {
    const b = req.body as {
      title?: string;
      showName?: string;
      audioUrl?: string;
      coverUrl?: string;
      description?: string;
      segments?: { start: number; end: number; text_en: string; text_zh?: string }[];
    };
    if (!b.title || !b.audioUrl) {
      return reply.code(400).send({ error: '标题与音频链接不能为空' });
    }
    const db = getDb();
    const r = db
      .prepare(
        'INSERT INTO podcasts (title, show_name, audio_url, cover_url, duration, description) VALUES (?,?,?,?,?,?)',
      )
      .run(b.title.trim(), b.showName?.trim() || '', b.audioUrl.trim(), b.coverUrl || null, 0, b.description?.trim() || '');
    const podId = lastId(r);

    if (Array.isArray(b.segments) && b.segments.length > 0) {
      const insSeg = db.prepare(
        'INSERT INTO podcast_segments (podcast_id, seq, start, end, text_en, text_zh) VALUES (?,?,?,?,?,?)',
      );
      b.segments.forEach((s, idx) => {
        insSeg.run(podId, idx, s.start || 0, s.end || 0, s.text_en || '', s.text_zh || '');
      });
    }
    return { id: podId, title: b.title };
  });

  app.post('/api/podcasts/import-bilibili', async (req, reply) => {
    const { url } = req.body as { url?: string };
    if (!url) return reply.code(400).send({ error: '缺少 url' });
    try {
      const bvid = await resolveBvid(url);
      const meta = await getVideoMeta(bvid);
      const cookie = getBilibiliCookie();

      // 获取音频流并下载
      const { url: audioStreamUrl, duration } = await getAudioStreamUrl(bvid, meta.cid, cookie);
      const saveDir = path.join(process.cwd(), 'static', 'audio', 'podcasts');
      mkdirSync(saveDir, { recursive: true });
      const savePath = path.join(saveDir, `${bvid}.m4s`);
      await downloadAudio(audioStreamUrl, savePath);

      // 尝试获取字幕（lan 兼容 B 站 AI 字幕的 ai-zh / ai-en 前缀）
      let segments: TranscriptSegment[] = [];
      let hasSubtitles = false;
      let subtitleIsEn = false;
      let subtitleError = '';
      try {
        const { subtitles } = await getPlayerData(bvid, meta.cid, cookie);
        if (subtitles.length > 0) {
          const isEn = (lan: string) => /(^|[-_])en/i.test(lan);
          const isZh = (lan: string) => /(^|[-_])zh/i.test(lan);
          const enSub = subtitles.find((s) => isEn(s.lan));
          const zhSub = subtitles.find((s) => isZh(s.lan));
          const primary = enSub || zhSub || subtitles[0];
          subtitleIsEn = isEn(primary.lan);
          segments = await getTranscriptFromUrl(primary.url);
          hasSubtitles = segments.length > 0;
          if (!hasSubtitles) subtitleError = '字幕轨道内容为空';
        } else if (cookie) {
          const loginState = await checkLogin(cookie);
          subtitleError =
            loginState === 'loggedIn'
              ? '该视频没有任何字幕轨道'
              : loginState === 'loggedOut'
                ? 'B 站 Cookie 已失效（未登录），AI 字幕需要登录态，请到「设置」页重新扫码登录'
                : '无法验证登录态（网络错误），未能确认 AI 字幕是否可用，请稍后重试';
        } else {
          subtitleError = '未配置 B 站 Cookie，AI 字幕需要登录态（可在「设置」页或 .env 配置）';
        }
      } catch (e) {
        subtitleError = `字幕获取失败: ${(e as Error).message}`;
      }
      if (subtitleError) app.log.warn({ bvid, subtitleError }, 'bilibili import: no subtitles');

      // 插入播客记录
      const db = getDb();
      const audioUrl = `/static/audio/podcasts/${bvid}.m4s`;
      const r = db
        .prepare(
          'INSERT INTO podcasts (title, show_name, audio_url, cover_url, duration) VALUES (?,?,?,?,?)',
        )
        .run(meta.title, meta.uploader, audioUrl, meta.cover, duration);
      const podId = lastId(r);

      // 插入字幕段落
      if (hasSubtitles && segments.length > 0) {
        const insSeg = db.prepare(
          'INSERT INTO podcast_segments (podcast_id, seq, start, end, text_en, text_zh) VALUES (?,?,?,?,?,?)',
        );
        segments.forEach((s, idx) => {
          insSeg.run(
            podId, idx, s.start, s.end,
            subtitleIsEn ? s.text : '',
            subtitleIsEn ? '' : s.text,
          );
        });
      }

      return {
        id: podId,
        title: meta.title,
        coverUrl: meta.cover,
        duration,
        segmentCount: segments.length,
        hasSubtitles,
        subtitleError: hasSubtitles ? undefined : subtitleError || '未知原因',
      };
    } catch (e) {
      return reply.code(500).send({ error: (e as Error).message });
    }
  });

  app.post('/api/podcasts/:id/overview', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const db = getDb();
    const exists = db.prepare('SELECT id FROM podcasts WHERE id = ?').get(id);
    if (!exists) return reply.code(404).send({ error: 'not found' });
    const b = (req.body ?? {}) as Record<string, any>;
    const countHint = Math.min(12, Math.max(1, Math.round(Number(b.countHint)) || 6));
    const rows = db
      .prepare('SELECT start, end, text_en, text_zh FROM podcast_segments WHERE podcast_id = ? ORDER BY seq')
      .all(id) as any[];
    const segs = rows
      .map((r) => ({ start: Number(r.start) || 0, end: Number(r.end) || 0, text: String(r.text_en || r.text_zh || '').trim() }))
      .filter((s) => s.text);
    if (segs.length === 0) return reply.code(400).send({ error: '该播客没有逐字稿，无法生成 Overview' });
    try {
      const chapters = await generateOverview(segs, countHint);
      if (chapters.length === 0) return reply.code(502).send({ error: 'LLM 未返回章节内容' });
      db.prepare(
        "INSERT INTO podcast_overview (podcast_id, content) VALUES (?, ?) ON CONFLICT(podcast_id) DO UPDATE SET content = excluded.content, created_at = datetime('now')",
      ).run(id, JSON.stringify(chapters));
      return { ok: true, overview: JSON.stringify(chapters) };
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
  });

  app.delete('/api/podcasts/:id', async (req) => {
    const id = Number((req.params as { id: string }).id);
    const db = getDb();
    db.prepare('DELETE FROM podcast_segments WHERE podcast_id = ?').run(id);
    db.prepare('DELETE FROM podcast_overview WHERE podcast_id = ?').run(id);
    db.prepare('DELETE FROM annotations WHERE target_type = ? AND podcast_id = ?').run('podcast', id);
    db.prepare('DELETE FROM podcasts WHERE id = ?').run(id);
    return { ok: true };
  });

  // ── B 站扫码登录 & Cookie 管理 ──
  function persistBilibiliCredential(cookie: string, refreshToken: string): void {
    setSetting('bilibili.cookie', cookie);
    // 原子配对：新凭证未返回 refresh_token 时必须删除旧值，
    // 避免残留上一个账号的旧 token 与新 cookie 错配
    if (refreshToken) setSetting('bilibili.refresh_token', refreshToken);
    else deleteSetting('bilibili.refresh_token');
    setSetting('bilibili.cookie_updated_at', new Date().toISOString());
  }

  app.post('/api/bilibili/qr-login', async (_req, reply) => {
    try {
      const ticket = await generateQrLogin();
      return { qrcodeUrl: ticket.qrcodeUrl, qrcodeKey: ticket.qrcodeKey };
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
  });

  app.get('/api/bilibili/qr-status', async (req, reply) => {
    const qrcodeKey = (req.query as { qrcodeKey?: string }).qrcodeKey;
    if (!qrcodeKey) return reply.code(400).send({ error: '缺少 qrcodeKey' });
    try {
      const result = await pollQrLogin(qrcodeKey);
      if (result.status === 'success' && result.cookie) {
        persistBilibiliCredential(result.cookie, result.refreshToken || '');
      }
      return {
        status: result.status,
        code: result.code,
        message: result.message,
        loggedIn: result.status === 'success',
      };
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
  });

  app.get('/api/bilibili/login-status', async () => {
    // 契约：{ loggedIn, userName?, cookieUpdatedAt?, hasRefreshToken }
    const hasRefreshToken = Boolean(getSetting('bilibili.refresh_token'));
    const cookie = getBilibiliCookie();
    if (!cookie) {
      return { loggedIn: false, userName: undefined, cookieUpdatedAt: undefined, hasRefreshToken };
    }
    try {
      const nav = await getNavInfo(cookie);
      return {
        loggedIn: nav.loggedIn,
        userName: nav.userName,
        cookieUpdatedAt: getSetting('bilibili.cookie_updated_at'),
        hasRefreshToken,
      };
    } catch (e) {
      // 网络错误 ≠ 未登录：返回明确错误信息而非裸 500，前端据此提示重试
      return {
        loggedIn: false,
        userName: undefined,
        cookieUpdatedAt: getSetting('bilibili.cookie_updated_at'),
        hasRefreshToken,
        error: `无法验证登录态（网络错误）: ${(e as Error).message}`,
      };
    }
  });

  app.post('/api/bilibili/refresh-cookie', async (_req, reply) => {
    const cookie = getBilibiliCookie();
    if (!cookie) return reply.code(400).send({ error: '尚未配置 B 站 Cookie' });
    const refreshToken = getBilibiliRefreshToken();
    if (!refreshToken) {
      return reply.code(400).send({ error: '缺少 refresh_token，无法自动续期（请先扫码登录）' });
    }
    try {
      const result = await refreshBilibiliCookie(cookie, refreshToken);
      persistBilibiliCredential(result.cookie, result.refreshToken);
      return { ok: true, cookieUpdatedAt: getSetting('bilibili.cookie_updated_at') };
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
  });

  // ── AI 对话 ──
  app.post('/api/conversations', async (req, reply) => {
    const b = req.body as Record<string, any>;
    if (!b.targetType || !b.targetId) return reply.code(400).send({ error: '缺少参数' });
    const context = b.context || '';
    const r = getDb()
      .prepare('INSERT INTO conversations (target_type, target_id, context_json) VALUES (?,?,?)')
      .run(b.targetType, Number(b.targetId), JSON.stringify({ context }));
    const convId = lastId(r);
    if (b.firstMessage) {
      getDb()
        .prepare('INSERT INTO messages (conversation_id, role, content) VALUES (?,?,?)')
        .run(convId, 'user', b.firstMessage);
      try {
        const replyText = await chatReply(context, [{ role: 'user', content: b.firstMessage }]);
        getDb()
          .prepare('INSERT INTO messages (conversation_id, role, content) VALUES (?,?,?)')
          .run(convId, 'assistant', replyText);
        return {
          id: convId,
          messages: [
            { role: 'user', content: b.firstMessage },
            { role: 'assistant', content: replyText },
          ],
        };
      } catch (e) {
        return reply.code(502).send({ error: (e as Error).message });
      }
    }
    return { id: convId, messages: [] };
  });

  app.post('/api/conversations/:id/messages', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const b = req.body as Record<string, any>;
    if (!b.content) return reply.code(400).send({ error: '缺少 content' });
    const conv = getDb().prepare('SELECT * FROM conversations WHERE id = ?').get(id) as any;
    if (!conv) return reply.code(404).send({ error: 'not found' });
    let context = '';
    try {
      context = JSON.parse(conv.context_json).context || '';
    } catch { /* ignore */ }
    getDb()
      .prepare('INSERT INTO messages (conversation_id, role, content) VALUES (?,?,?)')
      .run(id, 'user', b.content);
    const history = getDb()
      .prepare('SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY id')
      .all(id) as any[];
    try {
      const replyText = await chatReply(
        context,
        history.map((m) => ({ role: m.role, content: m.content })),
      );
      getDb()
        .prepare('INSERT INTO messages (conversation_id, role, content) VALUES (?,?,?)')
        .run(id, 'assistant', replyText);
      return { reply: replyText };
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
  });

  app.get('/api/conversations/:id', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const conv = getDb().prepare('SELECT * FROM conversations WHERE id = ?').get(id) as any;
    if (!conv) return reply.code(404).send({ error: 'not found' });
    const messages = getDb()
      .prepare('SELECT role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY id')
      .all(id);
    return { id, targetType: conv.target_type, targetId: conv.target_id, messages };
  });

  // ── 设置 ──
  app.get('/api/settings', async () => getSettingsPayload());

  app.put('/api/settings', async (req) => {
    applySettings(req.body as any);
    return getSettingsPayload();
  });

  app.post('/api/settings/test', async (req, reply) => {
    void req;
    try {
      if (!getLlmConfig()) return reply.code(400).send({ error: '未配置 LLM API Key' });
      const sample = await translate('Hello', '中文');
      return { ok: true, sample };
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
  });

  // ── Daily Review ──────────────────────────────────────────
  app.get('/api/review/count', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const row = getDb()
      .prepare('SELECT COUNT(*) as n FROM annotations WHERE review_due IS NOT NULL AND review_due <= ?')
      .get(today) as { n: number };
    return { count: row.n };
  });

  app.get('/api/review/today', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const db = getDb();
    const items = db
      .prepare(
        `SELECT a.id, a.target_type, a.article_id, a.video_id, a.podcast_id,
                a.quote, a.context_before, a.context_after,
                a.translation, a.note, a.review_count, a.tag,
                ar.title AS article_title,
                v.title AS video_title,
                p.title AS podcast_title
         FROM annotations a
         LEFT JOIN articles ar ON a.article_id = ar.id AND a.target_type = 'article'
         LEFT JOIN videos v ON a.video_id = v.id AND a.target_type = 'video'
         LEFT JOIN podcasts p ON a.podcast_id = p.id AND a.target_type = 'podcast'
         WHERE a.review_due IS NOT NULL AND a.review_due <= ?
         ORDER BY a.review_due ASC, a.id ASC`,
      )
      .all(today) as any[];
    return { items, today };
  });

  app.post('/api/review/:id/keep', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const ann = getDb().prepare('SELECT review_count FROM annotations WHERE id = ?').get(id) as
      | { review_count: number }
      | undefined;
    if (!ann) return reply.code(404).send({ error: 'not found' });
    const count = (ann.review_count ?? 0) + 1;
    const daysUntilNext = Math.min(Math.pow(2, count - 1), 30);
    const due = new Date();
    due.setDate(due.getDate() + daysUntilNext);
    const dueStr = due.toISOString().slice(0, 10);
    getDb()
      .prepare("UPDATE annotations SET review_count = ?, review_due = ?, updated_at = datetime('now') WHERE id = ?")
      .run(count, dueStr, id);
    return { ok: true, nextDue: dueStr, daysUntilNext };
  });

  app.post('/api/review/:id/skip', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const ann = getDb().prepare('SELECT id FROM annotations WHERE id = ?').get(id);
    if (!ann) return reply.code(404).send({ error: 'not found' });
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dueStr = tomorrow.toISOString().slice(0, 10);
    getDb()
      .prepare("UPDATE annotations SET review_count = 0, review_due = ?, updated_at = datetime('now') WHERE id = ?")
      .run(dueStr, id);
    return { ok: true, nextDue: dueStr };
  });

  // ── Stats / Dashboard ─────────────────────────────────────
  app.get('/api/stats/summary', async () => {
    const db = getDb();
    const today = new Date().toISOString().slice(0, 10);

    const totalArticles = (db.prepare('SELECT COUNT(*) as n FROM articles').get() as { n: number }).n;
    const totalVideos = (db.prepare('SELECT COUNT(*) as n FROM videos').get() as { n: number }).n;
    const totalAnnotations = (db.prepare('SELECT COUNT(*) as n FROM annotations').get() as { n: number }).n;
    const totalReviewed = (db.prepare('SELECT COUNT(*) as n FROM annotations WHERE review_count > 0').get() as { n: number }).n;
    const reviewDue = (db.prepare('SELECT COUNT(*) as n FROM annotations WHERE review_due IS NOT NULL AND review_due <= ?').get(today) as { n: number }).n;

    const last30Activity = db
      .prepare(
        `SELECT date(created_at) as date, COUNT(*) as count
         FROM annotations
         WHERE created_at >= date('now', '-30 days')
         GROUP BY date(created_at)
         ORDER BY date ASC`,
      )
      .all() as { date: string; count: number }[];

    const weekRows = db
      .prepare(
        `SELECT date(created_at) as date, COUNT(*) as annotations
         FROM annotations
         WHERE created_at >= date('now', '-7 days')
         GROUP BY date(created_at)`,
      )
      .all() as { date: string; annotations: number }[];

    const articleWeekRows = db
      .prepare(
        `SELECT date(created_at) as date, COUNT(*) as articles
         FROM articles
         WHERE created_at >= date('now', '-7 days')
         GROUP BY date(created_at)`,
      )
      .all() as { date: string; articles: number }[];

    const weekMap = new Map<string, { articles: number; annotations: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      weekMap.set(d.toISOString().slice(0, 10), { articles: 0, annotations: 0 });
    }
    for (const r of articleWeekRows) {
      if (weekMap.has(r.date)) weekMap.get(r.date)!.articles = r.articles;
    }
    for (const r of weekRows) {
      if (weekMap.has(r.date)) weekMap.get(r.date)!.annotations = r.annotations;
    }
    const weeklyActivity = Array.from(weekMap.entries()).map(([date, v]) => ({ date, ...v }));

    return {
      totalArticles, totalVideos, totalAnnotations, totalReviewed, reviewDue,
      last30Activity, weeklyActivity,
      streak: computeStreak(),
    };
  });
}

/** 每日目标：阅读满 5 分钟（或有批注）即达成 */
const STREAK_GOAL_SECONDS = 300;
/** Streak 有效日：阅读满 1 分钟或产生过批注 */
const isActiveDay = (r: { read_seconds: number; annotation_count: number }) =>
  r.read_seconds >= 60 || r.annotation_count > 0;

function upsertActivity(date: string, addSeconds: number, addAnnotations: number): void {
  getDb()
    .prepare(
      `INSERT INTO activity_days (date, read_seconds, annotation_count) VALUES (?, ?, ?)
       ON CONFLICT(date) DO UPDATE SET
         read_seconds = read_seconds + excluded.read_seconds,
         annotation_count = annotation_count + excluded.annotation_count`,
    )
    .run(date, addSeconds, addAnnotations);
}

function computeStreak() {
  const db = getDb();
  const rows = db
    .prepare('SELECT date, read_seconds, annotation_count FROM activity_days ORDER BY date DESC LIMIT 400')
    .all() as { date: string; read_seconds: number; annotation_count: number }[];
  const map = new Map(rows.map((r) => [r.date, r]));
  const dateStr = (d: Date) => d.toISOString().slice(0, 10);

  const today = dateStr(new Date());
  const todayRow = map.get(today);
  const todaySeconds = todayRow?.read_seconds ?? 0;
  const todayAnnotations = todayRow?.annotation_count ?? 0;
  const todayDone = !!todayRow && isActiveDay(todayRow);
  const goalMet = todaySeconds >= STREAK_GOAL_SECONDS || todayAnnotations > 0;

  // 当前连击：今日已达标则含今日，否则从昨日起往回数
  let current = 0;
  const cursor = new Date();
  if (!todayDone) cursor.setDate(cursor.getDate() - 1);
  for (;;) {
    const r = map.get(dateStr(cursor));
    if (!r || !isActiveDay(r)) break;
    current += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  // 最长连击：活跃日升序扫描
  const activeDates = rows.filter(isActiveDay).map((r) => r.date).sort();
  let longest = 0;
  let run = 0;
  let prev: number | null = null;
  for (const ds of activeDates) {
    const t = Date.parse(`${ds}T00:00:00Z`);
    run = prev !== null && t - prev === 86400000 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = t;
  }

  // 最近 7 天圆点（含今日）
  const last7: { date: string; active: boolean }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = dateStr(d);
    const r = map.get(key);
    last7.push({ date: key, active: !!r && isActiveDay(r) });
  }

  return {
    current, longest, todayDone, todaySeconds, todayAnnotations,
    goalSeconds: STREAK_GOAL_SECONDS, goalMet, last7,
  };
}

function safeJsonArray(s: string): unknown[] {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
