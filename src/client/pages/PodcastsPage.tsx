import { useEffect, useState } from 'react';
import { api } from '../api';

type ImportMode = 'manual' | 'bilibili';

interface PodcastItem {
  id: number;
  title: string;
  show_name: string;
  audio_url: string;
  cover_url: string | null;
  duration: number;
  description: string;
  created_at: string;
}

function parseTimestamp(timeStr: string): number {
  const clean = timeStr.trim().replace(',', '.');
  const parts = clean.split(':').map(Number);
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  const n = parseFloat(clean);
  return isNaN(n) ? 0 : n;
}

function parseSubtitles(raw: string): { start: number; end: number; text_en: string; text_zh: string }[] {
  if (!raw.trim()) return [];
  const lines = raw.split('\n').map((l) => l.trim());
  const segments: { start: number; end: number; text_en: string; text_zh: string }[] = [];

  const timeArrowRegex = /^(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)/;
  let currentStart = -1;
  let currentEnd = -1;
  let currentText: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line === 'WEBVTT' || /^\d+$/.test(line)) continue;

    const m = line.match(timeArrowRegex);
    if (m) {
      if (currentStart >= 0 && currentText.length > 0) {
        segments.push({
          start: currentStart,
          end: currentEnd > currentStart ? currentEnd : currentStart + 4.0,
          text_en: currentText.join(' '),
          text_zh: '',
        });
        currentText = [];
      }
      currentStart = parseTimestamp(m[1]);
      currentEnd = parseTimestamp(m[2]);
      continue;
    }

    if (line === '') {
      if (currentStart >= 0 && currentText.length > 0) {
        segments.push({
          start: currentStart,
          end: currentEnd > currentStart ? currentEnd : currentStart + 4.0,
          text_en: currentText.join(' '),
          text_zh: '',
        });
        currentStart = -1;
        currentEnd = -1;
        currentText = [];
      }
      continue;
    }

    if (currentStart >= 0) {
      currentText.push(line);
    }
  }

  if (currentStart >= 0 && currentText.length > 0) {
    segments.push({
      start: currentStart,
      end: currentEnd > currentStart ? currentEnd : currentStart + 4.0,
      text_en: currentText.join(' '),
      text_zh: '',
    });
  }

  if (segments.length > 0) return segments;

  const validLines = lines.filter(Boolean);
  return validLines.map((l, idx) => ({
    start: idx * 4.0,
    end: (idx + 1) * 4.0,
    text_en: l,
    text_zh: '',
  }));
}

export default function PodcastsPage() {
  const [podcasts, setPodcasts] = useState<PodcastItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [title, setTitle] = useState('');
  const [showName, setShowName] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [description, setDescription] = useState('');
  const [transcriptText, setTranscriptText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // B站导入状态
  const [importMode, setImportMode] = useState<ImportMode>('manual');
  const [biliUrl, setBiliUrl] = useState('');
  const [biliImporting, setBiliImporting] = useState(false);
  const [biliSuccess, setBiliSuccess] = useState('');
  const [biliError, setBiliError] = useState('');

  const load = () => {
    setLoading(true);
    api<{ items: PodcastItem[] }>('/podcasts')
      .then((r) => {
        setPodcasts(r.items);
        setLoading(false);
      })
      .catch((e) => {
        setError((e as Error).message);
        setLoading(false);
      });
  };

  useEffect(() => {
    load();
  }, []);

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !audioUrl.trim()) {
      alert('请填写播客标题与音频链接');
      return;
    }
    setSubmitting(true);
    setError('');

    const segments = parseSubtitles(transcriptText);

    try {
      const res = await api<{ id: number }>('/podcasts/import', {
        method: 'POST',
        body: {
          title: title.trim(),
          showName: showName.trim(),
          audioUrl: audioUrl.trim(),
          coverUrl: coverUrl.trim() || null,
          description: description.trim(),
          segments,
        },
      });
      setShowImport(false);
      setTitle('');
      setShowName('');
      setAudioUrl('');
      setCoverUrl('');
      setDescription('');
      setTranscriptText('');
      load();
      window.location.hash = `/podcasts/${res.id}`;
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBilibiliImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!biliUrl.trim()) return;
    setBiliImporting(true);
    setBiliError('');
    setBiliSuccess('');
    try {
      const res = await api<{
        id: number;
        title: string;
        coverUrl: string;
        duration: number;
        segmentCount: number;
        hasSubtitles: boolean;
      }>('/podcasts/import-bilibili', { method: 'POST', body: { url: biliUrl.trim() } });
      setBiliSuccess(`已导入：${res.title}，共 ${res.segmentCount} 句逐字稿`);
      setBiliUrl('');
      load();
      // 2秒后跳转到新播客阅读器
      setTimeout(() => {
        window.location.hash = `/podcasts/${res.id}`;
      }, 1500);
    } catch (err) {
      setBiliError((err as Error).message);
    } finally {
      setBiliImporting(false);
    }
  };

  const remove = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm('确定要删除该播客单集吗？')) return;
    await api(`/podcasts/${id}`, { method: 'DELETE' }).catch(() => {});
    load();
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>技术播客精听 (Podcasts)</h1>
          <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
            🎧 地铁通勤沉浸式听力与口语影子跟读
          </div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => { setImportMode('manual'); setBiliError(''); setBiliSuccess(''); setShowImport(true); }}>
          + 导入播客单集
        </button>
      </div>

      {error && <div className="error" style={{ marginBottom: 12 }}>{error}</div>}

      {/* 导入弹窗 */}
      {showImport && (
        <div className="card" style={{ marginBottom: 16, background: '#f8fafc', border: '1.5px solid var(--primary)' }}>
          <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>导入英文技术播客</h3>

          {/* 模式切换 Tab */}
          <div style={{ display: 'flex', gap: 0, marginBottom: 14, borderBottom: '2px solid var(--border)' }}>
            <button
              type="button"
              onClick={() => { setImportMode('manual'); setBiliError(''); setBiliSuccess(''); }}
              style={{
                padding: '8px 18px',
                fontSize: 14,
                fontWeight: importMode === 'manual' ? 700 : 400,
                color: importMode === 'manual' ? 'var(--primary)' : 'var(--muted)',
                background: 'none',
                border: 'none',
                borderBottom: importMode === 'manual' ? '2px solid var(--primary)' : '2px solid transparent',
                marginBottom: -2,
                cursor: 'pointer',
                transition: 'all 0.15s',
              }}
            >
              手动导入
            </button>
            <button
              type="button"
              onClick={() => { setImportMode('bilibili'); setError(''); }}
              style={{
                padding: '8px 18px',
                fontSize: 14,
                fontWeight: importMode === 'bilibili' ? 700 : 400,
                color: importMode === 'bilibili' ? 'var(--primary)' : 'var(--muted)',
                background: 'none',
                border: 'none',
                borderBottom: importMode === 'bilibili' ? '2px solid var(--primary)' : '2px solid transparent',
                marginBottom: -2,
                cursor: 'pointer',
                transition: 'all 0.15s',
              }}
            >
              📺 从 B 站导入
            </button>
          </div>

          {/* 手动导入表单 */}
          {importMode === 'manual' && (
          <form onSubmit={handleImport}>
            <div className="form-row">
              <label>播客单集标题 *</label>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="如：Syntax.fm #780: Modern Web Architecture" required />
            </div>
            <div className="form-row">
              <label>所属节目名称</label>
              <input value={showName} onChange={(e) => setShowName(e.target.value)} placeholder="如：Syntax.fm / The Changelog" />
            </div>
            <div className="form-row">
              <label>音频直链 URL (.mp3 / .m4a / CDN) *</label>
              <input value={audioUrl} onChange={(e) => setAudioUrl(e.target.value)} placeholder="https://.../episode.mp3" required />
            </div>
            <div className="form-row">
              <label>封面图片 URL（可选）</label>
              <input value={coverUrl} onChange={(e) => setCoverUrl(e.target.value)} placeholder="https://.../cover.png" />
            </div>
            <div className="form-row">
              <label>单集简介（可选）</label>
              <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="简要描述本期探讨的技术主题…" />
            </div>
            <div className="form-row">
              <label>英文逐字稿文本（每行一句，可选）</label>
              <textarea
                value={transcriptText}
                onChange={(e) => setTranscriptText(e.target.value)}
                placeholder="粘贴英文逐字稿（每行一句，系统将自动划分时间戳）…"
                rows={4}
              />
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? '导入中…' : '确认导入'}
              </button>
              <button type="button" className="btn" onClick={() => setShowImport(false)}>
                取消
              </button>
            </div>
          </form>
          )}

          {/* B站导入表单 */}
          {importMode === 'bilibili' && (
          <form onSubmit={handleBilibiliImport}>
            <div className="form-row">
              <label>B 站视频链接或 BV 号</label>
              <input
                value={biliUrl}
                onChange={(e) => setBiliUrl(e.target.value)}
                placeholder="粘贴 B 站视频链接或 BV 号"
                required
              />
            </div>
            {biliError && <div className="error" style={{ marginBottom: 10 }}>{biliError}</div>}
            {biliSuccess && (
              <div style={{ marginBottom: 10, padding: '8px 12px', background: '#ecfdf5', color: '#065f46', borderRadius: 6, fontSize: 14, fontWeight: 500 }}>
                ✅ {biliSuccess}
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button type="submit" className="btn btn-primary" disabled={biliImporting}>
                {biliImporting ? '导入中…（正在下载音频，请耐心等待）' : '导入'}
              </button>
              <button type="button" className="btn" onClick={() => setShowImport(false)}>
                取消
              </button>
            </div>
          </form>
          )}
        </div>
      )}

      {loading && <div className="loading">加载播客库…</div>}

      {!loading && podcasts.length === 0 && (
        <div className="card loading">
          暂无播客单集。点击右上角「+ 导入播客单集」或重启服务加载精选单集！
        </div>
      )}

      {/* 播客列表 */}
      <div className="podcast-grid">
        {podcasts.map((p) => (
          <div
            className="card podcast-card-item"
            key={p.id}
            onClick={() => (window.location.hash = `/podcasts/${p.id}`)}
          >
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              {p.cover_url ? (
                <img src={p.cover_url} alt="" className="podcast-thumb" style={{ width: 68, height: 68, borderRadius: 8, objectFit: 'cover' }} />
              ) : (
                <div className="podcast-thumb-placeholder" style={{ width: 68, height: 68, borderRadius: 8, fontSize: 28 }}>
                  🎧
                </div>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.4, color: 'var(--text)' }}>
                  {p.title}
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  {p.show_name || 'Tech Podcast'} · {p.created_at.slice(0, 10)}
                </div>
                {p.description && (
                  <div className="muted" style={{ fontSize: 12, marginTop: 4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {p.description}
                  </div>
                )}
              </div>
            </div>

            <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border)', paddingTop: 8 }}>
              <span style={{ fontSize: 13, color: 'var(--primary)', fontWeight: 600 }}>
                ▶ 进入精听 & 跟读
              </span>
              <button
                className="btn btn-sm"
                style={{ fontSize: 11, padding: '2px 8px' }}
                onClick={(e) => remove(p.id, e)}
              >
                删除
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
