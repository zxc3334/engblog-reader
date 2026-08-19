import { useEffect, useState } from 'react';
import { api } from '../api';

interface Ann {
  id: number;
  target_type: string;
  article_id: number | null;
  video_id: number | null;
  quote: string;
  context_before: string;
  context_after: string;
  translation: string | null;
  note: string | null;
  created_at: string;
}

export default function NotesPage() {
  const [items, setItems] = useState<Ann[]>([]);
  const [error, setError] = useState('');

  const load = () =>
    api<{ items: Ann[] }>('/annotations')
      .then((r) => setItems(r.items))
      .catch((e) => setError((e as Error).message));

  useEffect(() => {
    load();
  }, []);

  const remove = async (id: number) => {
    if (!window.confirm('删除该批注？')) return;
    await api(`/annotations/${id}`, { method: 'DELETE' }).catch(() => {});
    load();
  };

  const link = (a: Ann) => (a.target_type === 'video' ? `#/videos/${a.video_id}` : `#/articles/${a.article_id}`);

  return (
    <div>
      <h1 className="page-title">我的笔记</h1>
      {error && <div className="error">{error}</div>}
      {items.length === 0 && !error && <div className="loading">暂无笔记，去文章或视频里划线批注吧</div>}
      {items.map((a) => (
        <div className="card" key={a.id} style={{ marginBottom: 10 }}>
          <div style={{ fontWeight: 600 }}>“{a.quote}”</div>
          {a.translation && <div className="muted">译：{a.translation}</div>}
          {a.note && <div>{a.note}</div>}
          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
            …{a.context_before.slice(-50)} 【{a.quote}】 {a.context_after.slice(0, 50)}…
          </div>
          <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
            <a className="btn btn-sm" href={link(a)}>查看原文</a>
            <button className="btn btn-sm" onClick={() => remove(a.id)}>删除</button>
          </div>
        </div>
      ))}
    </div>
  );
}
