import { useEffect, useState } from 'react';
import { api } from '../api';

interface ArticleMeta {
  id: number;
  title: string;
  author: string | null;
  cover_url: string | null;
  created_at: string;
}

export default function ArticlesPage() {
  const [items, setItems] = useState<ArticleMeta[]>([]);
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = () =>
    api<{ items: ArticleMeta[] }>('/articles')
      .then((r) => setItems(r.items))
      .catch((e) => setError((e as Error).message));

  useEffect(() => {
    load();
  }, []);

  const importArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setLoading(true);
    setError('');
    try {
      const r = await api<{ id: number }>('/articles/import', { method: 'POST', body: { url: url.trim() } });
      setUrl('');
      await load();
      window.location.hash = `/articles/${r.id}`;
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const remove = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm('删除该文章及其批注？')) return;
    await api(`/articles/${id}`, { method: 'DELETE' }).catch(() => {});
    load();
  };

  return (
    <div>
      <h1 className="page-title">技术文章</h1>
      <form onSubmit={importArticle} className="card" style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <input placeholder="粘贴文章链接 https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="btn btn-primary" type="submit" disabled={loading}>
          {loading ? '导入中…' : '导入'}
        </button>
      </form>
      {error && <div className="error" style={{ marginBottom: 8 }}>{error}</div>}
      {items.map((it) => (
        <div className="list-item" key={it.id} onClick={() => (window.location.hash = `/articles/${it.id}`)}>
          {it.cover_url ? <img className="thumb" src={it.cover_url} alt="" /> : <div className="thumb" />}
          <div className="meta">
            <div className="title">{it.title}</div>
            <div className="muted">{it.author || '未知作者'} · {it.created_at}</div>
          </div>
          <button className="btn btn-sm" onClick={(e) => remove(it.id, e)}>
            删除
          </button>
        </div>
      ))}
      {items.length === 0 && !error && <div className="loading">暂无文章，导入一篇开始精读吧</div>}
    </div>
  );
}
