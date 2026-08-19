import { useEffect, useState } from 'react';
import { api } from '../api';
import { speak } from '../lib/speech';
import { SCENARIO_TAG_LABELS, type ScenarioTag } from '../components/SelectionPopover';

interface ChunkItem {
  id: number;
  target_type: string;
  article_id: number | null;
  video_id: number | null;
  podcast_id: number | null;
  quote: string;
  context_before: string;
  context_after: string;
  translation: string | null;
  note: string | null;
  tag: ScenarioTag | null;
  created_at: string;
}

export default function NotesPage() {
  const [items, setItems] = useState<ChunkItem[]>([]);
  const [tagCounts, setTagCounts] = useState<Record<string, number>>({});
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = (tag = selectedTag, q = searchQuery) => {
    setLoading(true);
    const params = new URLSearchParams();
    if (tag && tag !== 'All') params.set('tag', tag);
    if (q.trim()) params.set('q', q.trim());

    api<{ items: ChunkItem[]; tagCounts: Record<string, number> }>(`/annotations?${params.toString()}`)
      .then((r) => {
        setItems(r.items);
        if (r.tagCounts) setTagCounts(r.tagCounts);
        setLoading(false);
      })
      .catch((e) => {
        setError((e as Error).message);
        setLoading(false);
      });
  };

  useEffect(() => {
    load('All', '');
  }, []);

  const handleTagClick = (t: string) => {
    setSelectedTag(t);
    load(t, searchQuery);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    load(selectedTag, searchQuery);
  };

  const remove = async (id: number) => {
    if (!window.confirm('确定要删除该词块吗？')) return;
    await api(`/annotations/${id}`, { method: 'DELETE' }).catch(() => {});
    load(selectedTag, searchQuery);
  };

  const link = (a: ChunkItem) => {
    if (a.target_type === 'podcast') return `#/podcasts/${a.podcast_id}`;
    if (a.target_type === 'video')   return `#/videos/${a.video_id}`;
    return `#/articles/${a.article_id}`;
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        <h1 className="page-title" style={{ margin: 0 }}>我的词块库 (Chunk Bank)</h1>
        <span className="muted">共积累 {tagCounts.All || items.length} 个词块</span>
      </div>

      {/* 搜索框 */}
      <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: 8, margin: '8px 0 12px' }}>
        <input
          placeholder="搜索词块、译文或工作场景用法…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <button type="submit" className="btn btn-primary" style={{ whiteSpace: 'nowrap' }}>
          搜索
        </button>
      </form>

      {/* 场景标签横向过滤栏 */}
      <div className="review-tag-filters" style={{ marginBottom: 16 }}>
        <button
          className={`btn btn-sm ${selectedTag === 'All' ? 'btn-primary' : ''}`}
          onClick={() => handleTagClick('All')}
        >
          全部 ({tagCounts.All || 0})
        </button>
        {(Object.keys(SCENARIO_TAG_LABELS) as ScenarioTag[]).map((t) => (
          <button
            key={t}
            className={`btn btn-sm ${selectedTag === t ? 'btn-primary' : ''}`}
            onClick={() => handleTagClick(t)}
          >
            {SCENARIO_TAG_LABELS[t].icon} {SCENARIO_TAG_LABELS[t].zh} ({tagCounts[t] || 0})
          </button>
        ))}
      </div>

      {error && <div className="error" style={{ marginBottom: 10 }}>{error}</div>}
      {loading && <div className="loading">加载词块库…</div>}

      {!loading && items.length === 0 && (
        <div className="card loading">
          未找到匹配的词块。在技术文章或播客中选中短语，点击「💡 词块解析」即可一键积累！
        </div>
      )}

      {items.map((a) => {
        const tagInfo = a.tag && SCENARIO_TAG_LABELS[a.tag]
          ? SCENARIO_TAG_LABELS[a.tag]
          : SCENARIO_TAG_LABELS.General;

        return (
          <div className="card chunk-bank-card" key={a.id} style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <div>
                <span className="scenario-badge" style={{ marginRight: 8 }}>
                  {tagInfo.icon} {tagInfo.zh}
                </span>
                <span style={{ fontWeight: 700, fontSize: 16, color: 'var(--text)' }}>
                  “{a.quote}”
                </span>
              </div>
              <button
                className="btn btn-sm"
                onClick={() => speak(a.quote)}
                title="发音"
                style={{ padding: '3px 8px' }}
              >
                🔊
              </button>
            </div>

            {a.translation && (
              <div style={{ color: 'var(--primary)', fontWeight: 600, fontSize: 14, margin: '6px 0 4px' }}>
                释义：{a.translation}
              </div>
            )}

            {a.note && (
              <div className="review-note" style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>
                {a.note}
              </div>
            )}

            <div className="muted" style={{ fontSize: 12, marginTop: 6, lineHeight: 1.5 }}>
              上下文：…{a.context_before.slice(-50)} 【<strong>{a.quote}</strong>】 {a.context_after.slice(0, 50)}…
            </div>

            <div style={{ marginTop: 10, display: 'flex', gap: 8, justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="muted" style={{ fontSize: 11 }}>{a.created_at}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <a className="btn btn-sm" href={link(a)}>查看原文</a>
                <button className="btn btn-sm" onClick={() => remove(a.id)}>删除</button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
