import { useEffect, useState, useMemo } from 'react';
import { api } from '../api';
import { speak } from '../lib/speech';
import { SCENARIO_TAG_LABELS, type ScenarioTag } from '../components/SelectionPopover';

interface ReviewItem {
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
  review_count: number;
  article_title: string | null;
  video_title: string | null;
  podcast_title: string | null;
}

export default function ReviewPage() {
  const [allItems, setAllItems] = useState<ReviewItem[]>([]);
  const [current, setCurrent] = useState(0);
  const [showTrans, setShowTrans] = useState(false);
  const [revealedCloze, setRevealedCloze] = useState(false);
  const [clozeMode, setClozeMode] = useState(true);
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [loading, setLoading] = useState(true);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ items: ReviewItem[] }>('/review/today')
      .then((r) => { setAllItems(r.items); setLoading(false); })
      .catch((e) => { setError((e as Error).message); setLoading(false); });
  }, []);

  const filteredItems = useMemo(() => {
    if (selectedTag === 'All') return allItems;
    return allItems.filter((it) => (it.tag || 'General') === selectedTag);
  }, [allItems, selectedTag]);

  const item = filteredItems[current];

  const handleTagChange = (t: string) => {
    setSelectedTag(t);
    setCurrent(0);
    setShowTrans(false);
    setRevealedCloze(false);
    setDone(false);
  };

  const next = (action: 'keep' | 'skip') => {
    if (!item) return;
    api(`/review/${item.id}/${action}`, { method: 'POST', body: {} }).catch(() => {});
    setShowTrans(false);
    setRevealedCloze(false);
    if (current + 1 >= filteredItems.length) {
      setDone(true);
    } else {
      setCurrent((c) => c + 1);
    }
  };

  const title = item
    ? (item.article_title || item.podcast_title || item.video_title || '未知来源')
    : '';

  const link = item
    ? item.target_type === 'podcast'
      ? `#/podcasts/${item.podcast_id}`
      : item.target_type === 'video'
      ? `#/videos/${item.video_id}`
      : `#/articles/${item.article_id}`
    : '';

  const tagInfo = item?.tag && SCENARIO_TAG_LABELS[item.tag]
    ? SCENARIO_TAG_LABELS[item.tag]
    : SCENARIO_TAG_LABELS.General;

  if (loading) return <div className="loading">加载中…</div>;
  if (error)   return <div className="error">{error}</div>;

  if (done || filteredItems.length === 0) {
    return (
      <div>
        <h1 className="page-title">每日复习 · 程序员词块</h1>

        {/* 标签过滤栏 */}
        <div className="review-tag-filters" style={{ marginBottom: 16 }}>
          <button className={`btn btn-sm ${selectedTag === 'All' ? 'btn-primary' : ''}`} onClick={() => handleTagChange('All')}>
            全部 ({allItems.length})
          </button>
          {(Object.keys(SCENARIO_TAG_LABELS) as ScenarioTag[]).map((t) => {
            const cnt = allItems.filter((x) => (x.tag || 'General') === t).length;
            if (cnt === 0) return null;
            return (
              <button
                key={t}
                className={`btn btn-sm ${selectedTag === t ? 'btn-primary' : ''}`}
                onClick={() => handleTagChange(t)}
              >
                {SCENARIO_TAG_LABELS[t].icon} {SCENARIO_TAG_LABELS[t].zh} ({cnt})
              </button>
            );
          })}
        </div>

        <div className="review-done">
          <div className="review-done-icon">🎉</div>
          <div className="review-done-title">
            {filteredItems.length === 0 ? '该分类今日暂无待复习词块' : `今日 ${filteredItems.length} 条复习全部完成！`}
          </div>
          <div className="muted" style={{ marginTop: 8 }}>
            {filteredItems.length === 0
              ? '可切换其他标签或去文章/播客中划取新词块。'
              : '坚持主动提取词块，外企口语交流更自信！'}
          </div>
          <div style={{ marginTop: 16, display: 'flex', gap: 8, justifyContent: 'center' }}>
            <a href="#/articles" className="btn btn-primary">去精读文章</a>
            <a href="#/podcasts" className="btn">去听播客</a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        <h1 className="page-title" style={{ margin: 0 }}>每日复习</h1>
        <button
          className={`btn btn-sm ${clozeMode ? 'btn-primary' : ''}`}
          onClick={() => setClozeMode((v) => !v)}
          title="开启后将遮挡词块，训练主动回忆能力"
        >
          {clozeMode ? '🧠 完形填空模式（开）' : '📖 完整浏览模式'}
        </button>
      </div>

      {/* 场景标签切换栏 */}
      <div className="review-tag-filters">
        <button className={`btn btn-sm ${selectedTag === 'All' ? 'btn-primary' : ''}`} onClick={() => handleTagChange('All')}>
          全部 ({allItems.length})
        </button>
        {(Object.keys(SCENARIO_TAG_LABELS) as ScenarioTag[]).map((t) => {
          const cnt = allItems.filter((x) => (x.tag || 'General') === t).length;
          if (cnt === 0) return null;
          return (
            <button
              key={t}
              className={`btn btn-sm ${selectedTag === t ? 'btn-primary' : ''}`}
              onClick={() => handleTagChange(t)}
            >
              {SCENARIO_TAG_LABELS[t].icon} {SCENARIO_TAG_LABELS[t].zh} ({cnt})
            </button>
          );
        })}
      </div>

      <div className="muted" style={{ margin: '8px 0 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span>{current + 1} / {filteredItems.length} 条</span>
        <span>· 来自《{title}》</span>
        {item.review_count > 0 && <span>(已复习 {item.review_count} 次)</span>}
      </div>

      <div className="review-card">
        {/* 场景标签 Badge */}
        <div style={{ marginBottom: 10 }}>
          <span className="scenario-badge">
            {tagInfo.icon} {tagInfo.zh}
          </span>
        </div>

        {/* 上下文前文 */}
        {item.context_before && (
          <div className="review-context review-context-before">
            {item.context_before.slice(-140)}
          </div>
        )}

        {/* 核心词块展示 / 完形填空挖空 */}
        {clozeMode && !revealedCloze ? (
          <div
            className="review-quote cloze-mystery-box"
            onClick={() => { setRevealedCloze(true); speak(item.quote); }}
            title="点击揭晓词块并朗读发音"
          >
            <span style={{ letterSpacing: '2px' }}>[ &nbsp;❓ 点击揭晓词块 &nbsp;]</span>
            <span className="cloze-hint">💡 试着在脑海中回忆对应英文表达</span>
          </div>
        ) : (
          <div
            className="review-quote"
            onClick={() => speak(item.quote)}
            title="点击朗读发音"
          >
            {item.quote}
            <span className="review-speak-hint">🔊</span>
          </div>
        )}

        {/* 上下文后文 */}
        {item.context_after && (
          <div className="review-context review-context-after">
            {item.context_after.slice(0, 140)}
          </div>
        )}

        {/* 译文提示（点击展开） */}
        <div style={{ marginTop: 12 }}>
          {!showTrans ? (
            <button className="btn btn-sm" onClick={() => setShowTrans(true)}>
              中文释义与译文 ▼
            </button>
          ) : (
            <div className="review-translation">
              {item.translation || '（暂无中文释义）'}
            </div>
          )}
        </div>

        {/* 笔记 & AI 外企例句解析 */}
        {item.note && (
          <div className="review-note" style={{ whiteSpace: 'pre-wrap' }}>
            {item.note}
          </div>
        )}

        {/* 查看原文出处 */}
        <div style={{ marginTop: 14 }}>
          <a href={link} className="btn btn-sm" style={{ fontSize: 12 }}>
            📄 查看出处
          </a>
        </div>
      </div>

      {/* 操作按钮 */}
      <div className="review-actions">
        <button className="btn review-btn-skip" onClick={() => next('skip')}>
          ↩ 没想起来
          <span className="review-btn-hint">明天重新复习</span>
        </button>
        <button className="btn review-btn-keep" onClick={() => next('keep')}>
          ✓ 顺利掌握
          <span className="review-btn-hint">
            {item.review_count === 0 ? '1 天后' : `${Math.min(Math.pow(2, item.review_count), 30)} 天后`}
          </span>
        </button>
      </div>

      {/* 进度条 */}
      <div className="review-progress">
        <div className="review-progress-bar" style={{ width: `${((current) / filteredItems.length) * 100}%` }} />
      </div>
    </div>
  );
}
