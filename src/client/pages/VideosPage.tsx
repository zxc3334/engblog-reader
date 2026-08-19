import { useEffect, useState } from 'react';
import { api } from '../api';

interface VideoMeta {
  id: number;
  bvid: string;
  title: string;
  cover_url: string | null;
  uploader: string | null;
  duration: number;
  created_at: string;
}

function fmt(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function VideosPage() {
  const [items, setItems] = useState<VideoMeta[]>([]);
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hint, setHint] = useState('');

  const load = () =>
    api<{ items: VideoMeta[] }>('/videos')
      .then((r) => setItems(r.items))
      .catch((e) => setError((e as Error).message));

  useEffect(() => {
    load();
  }, []);

  const importVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setLoading(true);
    setError('');
    setHint('');
    try {
      const r = await api<any>('/videos/import', { method: 'POST', body: { url: url.trim() } });
      setUrl('');
      if (r.hint) setHint(r.hint);
      await load();
      window.location.hash = `/videos/${r.id}`;
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h1 className="page-title">视频精读</h1>
      <form onSubmit={importVideo} className="card" style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <input placeholder="粘贴 B 站链接或 BV 号" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="btn btn-primary" type="submit" disabled={loading}>
          {loading ? '解析中…' : '导入'}
        </button>
      </form>
      {error && <div className="error" style={{ marginBottom: 8 }}>{error}</div>}
      {hint && <div className="muted" style={{ marginBottom: 8 }}>{hint}</div>}
      {items.map((it) => (
        <div className="list-item" key={it.id} onClick={() => (window.location.hash = `/videos/${it.id}`)}>
          {it.cover_url ? <img className="thumb" src={it.cover_url} alt="" /> : <div className="thumb" />}
          <div className="meta">
            <div className="title">{it.title}</div>
            <div className="muted">{it.uploader || 'UP 主'} · {fmt(it.duration)}</div>
          </div>
        </div>
      ))}
      {items.length === 0 && !error && <div className="loading">暂无视频，导入一个 B 站视频开始精读</div>}
    </div>
  );
}
