import { useEffect, useState } from 'react';
import { api } from '../api';
import { getSelectionInfo } from '../lib/selection';
import { speak } from '../lib/speech';
import SelectionPopover from '../components/SelectionPopover';
import ChatModal from '../components/ChatModal';

interface Segment {
  id: number;
  seq: number;
  start: number;
  end: number;
  text_zh: string;
  text_en: string;
  source: string;
}
interface OverviewItem {
  id: number;
  seq: number;
  title: string;
  start: number;
  end: number;
  summary: string[];
  keyQuotes: { text: string; start: number; end: number }[];
  source: string;
}
interface Annotation {
  id: number;
  quote: string;
  context_before: string;
  context_after: string;
  translation: string | null;
  note: string | null;
  created_at: string;
}
interface VideoDetail {
  id: number;
  bvid: string;
  title: string;
  cover_url: string | null;
  uploader: string | null;
  duration: number;
  description: string;
  segments: Segment[];
  overview: OverviewItem[];
  annotations: Annotation[];
}

function fmt(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export default function VideoReaderPage({ id }: { id: number }) {
  const [v, setV] = useState<VideoDetail | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'transcript' | 'overview' | 'notes'>('transcript');
  const [bilingual, setBilingual] = useState<'zh' | 'en' | 'both'>('zh');
  const [busy, setBusy] = useState('');
  const [pop, setPop] = useState<{
    x: number; y: number; quote: string; before: string; after: string; positionRef: Record<string, unknown>;
  } | null>(null);
  const [chat, setChat] = useState<{ context: string } | null>(null);
  const [activeSeq, setActiveSeq] = useState(0);

  const load = () =>
    api<VideoDetail>(`/videos/${id}`)
      .then(setV)
      .catch((e) => setError((e as Error).message));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const checkSelection = () => {
    if (pop || chat) return;
    const info = getSelectionInfo();
    if (!info) return;
    const sel = window.getSelection();
    let el = sel?.anchorNode?.parentElement as HTMLElement | null;
    while (el && !el.hasAttribute?.('data-seq')) el = el.parentElement;
    const seq = el ? Number(el.getAttribute('data-seq')) : 0;
    const segs = v?.segments || [];
    const before = segs.slice(Math.max(0, seq - 2), seq).map((s) => s.text_zh).join(' ');
    const after = segs.slice(seq + 1, seq + 3).map((s) => s.text_zh).join(' ');
    setPop({
      x: info.rect.left + info.rect.width / 2,
      y: info.rect.bottom,
      quote: info.quote,
      before,
      after,
      positionRef: { seq, start: segs[seq]?.start, end: segs[seq]?.end, quote: info.quote },
    });
  };

  const jumpTo = (seq: number) => {
    setActiveSeq(seq);
    document.querySelector(`[data-seq="${seq}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const seqAt = (t: number): number => {
    const segs = v?.segments || [];
    let best = 0;
    for (let i = 0; i < segs.length; i++) {
      if (segs[i].start <= t) best = i;
      else break;
    }
    return best;
  };

  const openBili = (t: number) => {
    if (v) window.open(`https://www.bilibili.com/video/${v.bvid}?t=${Math.floor(t)}`, '_blank');
  };

  const doTranslate = async () => {
    setBusy('translate');
    setError('');
    try {
      await api(`/videos/${id}/translate`, { method: 'POST', body: { targetLang: '英文' } });
      await load();
      setBilingual('both');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  const doOverview = async () => {
    setBusy('overview');
    setError('');
    try {
      await api(`/videos/${id}/overview`, { method: 'POST', body: {} });
      await load();
      setTab('overview');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  const askAi = () => {
    if (!pop) return;
    const ctx = `视频标题：${v?.title || ''}\n\n上文：${pop.before}\n选中文本：${pop.quote}\n下文：${pop.after}`;
    setChat({ context: ctx });
    setPop(null);
  };

  if (error && !v) return <div className="error">{error}</div>;
  if (!v) return <div className="loading">加载中…</div>;

  const translatedCount = v.segments.filter((s) => s.text_en).length;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <a href="#/videos" className="btn btn-sm">← 返回</a>
        <button className="btn btn-sm" onClick={doTranslate} disabled={busy !== ''}>
          {busy === 'translate' ? '翻译中…' : translatedCount === 0 ? '生成双语' : '重新翻译'}
        </button>
        <button className="btn btn-sm" onClick={doOverview} disabled={busy !== ''}>
          {busy === 'overview' ? '生成中…' : '生成 Overview'}
        </button>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <h1 className="page-title" style={{ fontSize: 18, margin: '0 0 6px' }}>{v.title}</h1>
        <div className="muted">{v.uploader || 'UP 主'} · {fmt(v.duration)} · 已生成 {translatedCount}/{v.segments.length} 句译文</div>
        <div style={{ marginTop: 6 }}>
          <a className="btn btn-sm" href={`https://www.bilibili.com/video/${v.bvid}`} target="_blank" rel="noreferrer">去 B 站观看</a>
        </div>
      </div>

      {error && <div className="error" style={{ marginBottom: 8 }}>{error}</div>}

      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        {(['transcript', 'overview', 'notes'] as const).map((t) => (
          <button key={t} className={tab === t ? 'btn btn-primary btn-sm' : 'btn btn-sm'} onClick={() => setTab(t)}>
            {t === 'transcript' ? `逐字稿` : t === 'overview' ? `Overview` : `批注 (${v.annotations.length})`}
          </button>
        ))}
        {tab === 'transcript' && (
          <select style={{ width: 'auto', marginLeft: 'auto' }} value={bilingual} onChange={(e) => setBilingual(e.target.value as any)}>
            <option value="zh">只看原文</option>
            <option value="both">双语对照</option>
            <option value="en">只看译文</option>
          </select>
        )}
      </div>

      {tab === 'transcript' && (
        <div className="card" onMouseUp={checkSelection} onTouchEnd={() => setTimeout(checkSelection, 30)}>
          {v.segments.length === 0 && <div className="muted">未获取到逐字稿。若视频有字幕，请在「设置」中填入 B 站 Cookie 后重新导入。</div>}
          {v.segments.map((s) => (
            <div key={s.id} className={`segment ${s.seq === activeSeq ? 'active' : ''}`} data-seq={s.seq} onClick={() => openBili(s.start)}>
              <div>
                <span className="time">{fmt(s.start)}</span>
                {bilingual !== 'en' && <span className="zh">{s.text_zh}</span>}
              </div>
              {bilingual !== 'zh' && s.text_en && <div className="en">{s.text_en}</div>}
              {bilingual !== 'zh' && !s.text_en && <div className="muted" style={{ fontSize: 12 }}>（未翻译）</div>}
            </div>
          ))}
        </div>
      )}

      {tab === 'overview' && (
        <div>
          {v.overview.length === 0 && (
            <div className="muted">暂无 Overview。点击上方「生成 Overview」，AI 会把视频总结成若干段。</div>
          )}
          {v.overview.map((o) => (
            <div key={o.id} className="overview-chapter" onClick={() => jumpTo(seqAt(o.start))}>
              <div className="chapter-title">{fmt(o.start)} - {fmt(o.end)} · {o.title}</div>
              {o.summary.length > 0 && (
                <ul>{o.summary.map((x, i) => <li key={i}>{x}</li>)}</ul>
              )}
              {o.keyQuotes.map((q, i) => (
                <div key={i} className="quote">“{q.text}” <span className="muted">({fmt(q.start)})</span></div>
              ))}
            </div>
          ))}
        </div>
      )}

      {tab === 'notes' && (
        <div className="card">
          {v.annotations.length === 0 && <div className="muted">还没有笔记，在逐字稿中划线即可批注。</div>}
          {v.annotations.map((a) => (
            <div key={a.id} style={{ borderBottom: '1px solid var(--border)', padding: '8px 0' }}>
              <div style={{ fontWeight: 600 }}>“{a.quote}”</div>
              {a.translation && <div className="muted">译：{a.translation}</div>}
              {a.note && <div>{a.note}</div>}
              <div className="muted" style={{ fontSize: 12 }}>
                上下文：…{a.context_before.slice(-60)} 【{a.quote}】 {a.context_after.slice(0, 60)}…
              </div>
            </div>
          ))}
        </div>
      )}

      {pop && (
        <SelectionPopover
          x={pop.x}
          y={pop.y}
          quote={pop.quote}
          before={pop.before}
          after={pop.after}
          positionRef={pop.positionRef}
          target={{ type: 'video', id }}
          targetLang="英文"
          onAsk={askAi}
          onClose={() => setPop(null)}
          onSaved={() => load()}
        />
      )}

      {chat && <ChatModal target={{ type: 'video', id }} context={chat.context} onClose={() => setChat(null)} />}
    </div>
  );
}
