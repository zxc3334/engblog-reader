import { useEffect, useState } from 'react';
import { api } from '../api';
import { speak } from '../lib/speech';

interface ReviewItem {
  id: number;
  target_type: string;
  article_id: number | null;
  video_id: number | null;
  quote: string;
  context_before: string;
  context_after: string;
  translation: string | null;
  note: string | null;
  review_count: number;
  article_title: string | null;
  video_title: string | null;
}

export default function ReviewPage() {
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [current, setCurrent] = useState(0);
  const [showTrans, setShowTrans] = useState(false);
  const [loading, setLoading] = useState(true);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ items: ReviewItem[] }>('/review/today')
      .then(r => { setItems(r.items); setLoading(false); })
      .catch(e => { setError((e as Error).message); setLoading(false); });
  }, []);

  const item = items[current];

  const next = (action: 'keep' | 'skip') => {
    if (!item) return;
    api(`/review/${item.id}/${action}`, { method: 'POST', body: {} }).catch(() => {});
    setShowTrans(false);
    if (current + 1 >= items.length) {
      setDone(true);
    } else {
      setCurrent(c => c + 1);
    }
  };

  const title = item
    ? (item.article_title || item.video_title || '未知来源')
    : '';

  const link = item
    ? (item.target_type === 'video' ? `#/videos/${item.video_id}` : `#/articles/${item.article_id}`)
    : '';

  if (loading) return <div className="loading">加载中…</div>;
  if (error)   return <div className="error">{error}</div>;

  if (done || items.length === 0) {
    return (
      <div>
        <h1 className="page-title">每日复习</h1>
        <div className="review-done">
          <div className="review-done-icon">🎉</div>
          <div className="review-done-title">
            {items.length === 0 ? '今日暂无需要复习的内容' : `今日 ${items.length} 条复习完成！`}
          </div>
          <div className="muted" style={{ marginTop: 8 }}>
            {items.length === 0
              ? '先去文章或视频里划线批注，批注会自动加入复习队列。'
              : '坚持每天复习，效果翻倍。明天见！'}
          </div>
          <a href="#/articles" className="btn btn-primary" style={{ marginTop: 16 }}>去阅读文章</a>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">每日复习</h1>
      <div className="muted" style={{ marginBottom: 12 }}>
        {current + 1} / {items.length}条 · 来自《{title}》
        {item.review_count > 0 && <span style={{ marginLeft: 8 }}>已复习 {item.review_count} 次</span>}
      </div>

      <div className="review-card">
        {/* 上下文前文 */}
        {item.context_before && (
          <div className="review-context review-context-before">
            {item.context_before.slice(-120)}
          </div>
        )}

        {/* 核心划线词/句 */}
        <div className="review-quote" onClick={() => speak(item.quote)}>
          {item.quote}
          <span className="review-speak-hint">🔊</span>
        </div>

        {/* 上下文后文 */}
        {item.context_after && (
          <div className="review-context review-context-after">
            {item.context_after.slice(0, 120)}
          </div>
        )}

        {/* 译文（点击展开）*/}
        {item.translation ? (
          <div style={{ marginTop: 12 }}>
            {!showTrans ? (
              <button className="btn btn-sm" onClick={() => setShowTrans(true)}>显示译文 ▼</button>
            ) : (
              <div className="review-translation">{item.translation}</div>
            )}
          </div>
        ) : (
          <div className="muted" style={{ marginTop: 12, fontSize: 13 }}>（无译文）</div>
        )}

        {/* 笔记 */}
        {item.note && (
          <div className="review-note">{item.note}</div>
        )}

        {/* 跳转原文 */}
        <div style={{ marginTop: 12 }}>
          <a href={link} className="btn btn-sm" style={{ fontSize: 12 }}>📄 查看原文</a>
        </div>
      </div>

      {/* 操作按钮 */}
      <div className="review-actions">
        <button className="btn review-btn-skip" onClick={() => next('skip')}>
          ↩ 再看看
          <span className="review-btn-hint">明天再来</span>
        </button>
        <button className="btn review-btn-keep" onClick={() => next('keep')}>
          ✓ 记住了
          <span className="review-btn-hint">
            {item.review_count === 0 ? '1天后' : `${Math.min(Math.pow(2, item.review_count), 30)}天后`}
          </span>
        </button>
      </div>

      {/* 进度条 */}
      <div className="review-progress">
        <div className="review-progress-bar" style={{ width: `${((current) / items.length) * 100}%` }} />
      </div>
    </div>
  );
}
