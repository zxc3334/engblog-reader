import { useEffect, useRef, useState, useCallback } from 'react';
import { api } from '../api';
import { getSelectionInfo, highlightAndScroll } from '../lib/selection';
import { getWordAtCaret, wrapWord, unwrapWord } from '../lib/word';
import { speak, stopSpeak, speakParagraphs, getTtsRate, setTtsRate } from '../lib/speech';
import { useReadingTimer } from '../lib/activity';
import {
  getReaderFontSize, setReaderFontSize,
  getReaderTheme, setReaderTheme,
  FONT_SIZES, type ReaderTheme,
} from '../lib/reading';
import SelectionPopover from '../components/SelectionPopover';
import WordPopover from '../components/WordPopover';
import CelebrationModal from '../components/CelebrationModal';

interface Annotation {
  id: number;
  quote: string;
  context_before: string;
  context_after: string;
  translation: string | null;
  note: string | null;
  created_at: string;
}

interface ArticleDetail {
  id: number;
  title: string;
  author: string | null;
  content_html: string;
  content_text: string;
  read_progress: number;
  finished_at: string | null;
  annotations: Annotation[];
}

interface PopState {
  x: number;
  y: number;
  quote: string;
  before: string;
  after: string;
  positionRef: Record<string, unknown>;
}

interface WordPopState {
  x: number;
  y: number;
  word: string;
  sentence: string;
}

const THEMES: { key: ReaderTheme; label: string }[] = [
  { key: 'default', label: '默认' },
  { key: 'sepia', label: '米黄' },
  { key: 'night', label: '夜间' },
];

export default function ArticleReaderPage({ id }: { id: number }) {
  const [art, setArt] = useState<ArticleDetail | null>(null);
  const [error, setError] = useState('');
  const [pop, setPop] = useState<PopState | null>(null);
  const [wordPop, setWordPop] = useState<WordPopState | null>(null);
  const [showNotes, setShowNotes] = useState(false);
  const [showTtsPanel, setShowTtsPanel] = useState(false);
  const [showReaderSettings, setShowReaderSettings] = useState(false);
  const [ttsRate, setTtsRateState] = useState(() => getTtsRate());
  const [isReading, setIsReading] = useState(false);
  const [fontSize, setFontSizeState] = useState(() => getReaderFontSize());
  const [theme, setThemeState] = useState<ReaderTheme>(() => getReaderTheme());
  const [immersive, setImmersive] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [showResume, setShowResume] = useState(false);
  const [finished, setFinished] = useState(false);
  const [celebrate, setCelebrate] = useState<{ title: string; subtitle: string } | null>(null);

  const contentRef = useRef<HTMLDivElement>(null);
  const cancelReadRef = useRef<(() => void) | null>(null);
  const wordFlashRef = useRef<HTMLSpanElement | null>(null);
  const reportTimerRef = useRef<number | null>(null);
  const lastProgressRef = useRef(0);
  const finishedRef = useRef(false);

  const load = () =>
    api<ArticleDetail>(`/articles/${id}`)
      .then((a) => {
        setArt(a);
        finishedRef.current = !!a.finished_at;
        setFinished(!!a.finished_at);
        setShowResume(a.read_progress > 0.02 && a.read_progress < 0.95);
        lastProgressRef.current = a.read_progress;
      })
      .catch((e) => setError((e as Error).message));

  useEffect(() => { load(); }, [id]);

  // 阅读时长打卡（Streak 数据源），达成每日目标时庆祝
  useReadingTimer(!!art && !error, (days) =>
    setCelebrate({
      title: '今日目标达成！',
      subtitle: days > 0 ? `已连续学习 ${days} 天，明天继续～` : '明天继续保持哦～',
    }),
  );

  /** 按"视口底部以上段落数 / 总段落数"计算阅读进度并上报 */
  const reportProgress = useCallback(async () => {
    const blocks = Array.from(contentRef.current?.querySelectorAll(':scope > *') ?? []);
    if (blocks.length === 0) return;
    const fold = window.innerHeight;
    let passed = 0;
    for (const el of blocks) {
      if ((el as HTMLElement).getBoundingClientRect().top < fold) passed++;
    }
    const progress = Math.min(1, passed / blocks.length);
    if (Math.abs(progress - lastProgressRef.current) < 0.01) return;
    lastProgressRef.current = progress;
    try {
      const res = await api<{ finished: boolean }>(`/articles/${id}/progress`, {
        method: 'PATCH',
        body: { progress },
      });
      if (res.finished && !finishedRef.current) {
        finishedRef.current = true;
        setFinished(true);
        setCelebrate({ title: '读完了这篇文章！', subtitle: '积少成多，继续保持～' });
      }
    } catch {
      /* 进度上报失败可忽略 */
    }
  }, [id]);

  const reportRef = useRef(reportProgress);
  reportRef.current = reportProgress;

  // 滚动：沉浸模式进度条 + 防抖上报进度
  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      setScrollPct(max > 0 ? Math.min(1, window.scrollY / max) : 0);
      if (reportTimerRef.current) window.clearTimeout(reportTimerRef.current);
      reportTimerRef.current = window.setTimeout(() => void reportRef.current(), 1500);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (reportTimerRef.current) window.clearTimeout(reportTimerRef.current);
    };
  }, []);

  // 沉浸模式：隐藏顶栏
  useEffect(() => {
    document.body.classList.toggle('immersive', immersive);
    return () => document.body.classList.remove('immersive');
  }, [immersive]);

  /** 拖选 → 原划线弹窗；单击（选区折叠）→ 点词即查 */
  const handleTextInteraction = () => {
    if (pop || wordPop) return;
    const info = getSelectionInfo();
    if (info) {
      setPop({
        x: info.rect.left + info.rect.width / 2,
        y: info.rect.bottom,
        quote: info.quote,
        before: info.before,
        after: info.after,
        positionRef: info.positionRef,
      });
      return;
    }
    const hit = getWordAtCaret();
    if (!hit) return;
    const span = wrapWord(hit);
    wordFlashRef.current = span;
    const rect = span?.getBoundingClientRect();
    setWordPop({
      word: hit.word,
      sentence: hit.sentence,
      x: rect ? rect.left + rect.width / 2 : window.innerWidth / 2,
      y: rect ? rect.bottom : window.innerHeight / 2,
    });
  };

  const closeWordPop = () => {
    unwrapWord(wordFlashRef.current);
    wordFlashRef.current = null;
    setWordPop(null);
  };

  const resumeReading = () => {
    const blocks = Array.from(contentRef.current?.querySelectorAll(':scope > *') ?? []);
    if (blocks.length === 0 || !art) return;
    const idx = Math.min(blocks.length - 1, Math.floor(art.read_progress * blocks.length));
    blocks[idx].scrollIntoView({ behavior: 'smooth', block: 'start' });
    setShowResume(false);
  };

  const handleRateChange = (val: number) => {
    setTtsRateState(val);
    setTtsRate(val);
  };

  const handleFontSize = (size: number) => {
    setFontSizeState(size);
    setReaderFontSize(size);
  };

  const handleTheme = (t: ReaderTheme) => {
    setThemeState(t);
    setReaderTheme(t);
  };

  const handleReadAll = async () => {
    if (isReading) {
      cancelReadRef.current?.();
      cancelReadRef.current = null;
      setIsReading(false);
      return;
    }
    if (!contentRef.current) return;
    setIsReading(true);
    const cancel = await speakParagraphs(contentRef.current, () => setIsReading(false));
    cancelReadRef.current = cancel;
  };

  // 组件卸载时停止朗读
  useEffect(() => () => { cancelReadRef.current?.(); stopSpeak(); }, []);

  if (error) return <div className="error">{error}</div>;
  if (!art)  return <div className="loading">加载中…</div>;

  return (
    <div className={`reader-page theme-${theme}`}>
      {immersive && (
        <div className="immersive-progress">
          <div className="immersive-progress-bar" style={{ width: `${Math.round(scrollPct * 100)}%` }} />
        </div>
      )}

      {/* 工具栏 */}
      <div className="reader-toolbar">
        {!immersive && <a href="#/articles" className="btn btn-sm">← 返回</a>}
        <button className="btn btn-sm" onClick={handleReadAll} style={isReading ? { color: 'var(--primary)' } : {}}>
          {isReading ? '⏹ 停止' : '▶ 朗读全文'}
        </button>
        <button className="btn btn-sm" onClick={() => setShowNotes(v => !v)}>
          批注 ({art.annotations.length})
        </button>
        <button className="btn btn-sm" onClick={() => setShowReaderSettings(v => !v)} title="字号与主题">
          Aa
        </button>
        <button className="btn btn-sm" onClick={() => setImmersive(v => !v)} title="沉浸模式">
          {immersive ? '退出沉浸' : '沉浸'}
        </button>
        {finished && <span className="reader-finished">✓ 已读完</span>}
        {/* TTS 速度控件 */}
        <div className="tts-rate-wrap">
          <button className="btn btn-sm tts-rate-toggle" onClick={() => setShowTtsPanel(v => !v)} title="朗读速度">
            {ttsRate.toFixed(1)}x
          </button>
          {showTtsPanel && (
            <div className="tts-rate-panel">
              <span className="muted" style={{ fontSize: 12 }}>速度 {ttsRate.toFixed(1)}x</span>
              <input
                type="range" min={0.5} max={2} step={0.1}
                value={ttsRate}
                onChange={e => handleRateChange(Number(e.target.value))}
                style={{ width: '100%', margin: '6px 0' }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--muted)' }}>
                <span>0.5x 慢</span><span>1.0x 正常</span><span>2.0x 快</span>
              </div>
              <div style={{ display: 'flex', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
                {[0.75, 1.0, 1.25, 1.5, 2.0].map(r => (
                  <button key={r} className="btn btn-sm" style={ttsRate === r ? { background: 'var(--primary)', color: '#fff', border: 'none' } : {}} onClick={() => handleRateChange(r)}>
                    {r}x
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        {/* 阅读设置面板（字号 / 主题） */}
        {showReaderSettings && (
          <div className="reader-settings-panel">
            <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>字号</div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {FONT_SIZES.map(s => (
                <button
                  key={s}
                  className="btn btn-sm"
                  style={fontSize === s ? { background: 'var(--primary)', color: '#fff', border: 'none' } : {}}
                  onClick={() => handleFontSize(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="muted" style={{ fontSize: 12, margin: '8px 0 6px' }}>主题</div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {THEMES.map(t => (
                <button
                  key={t.key}
                  className="btn btn-sm"
                  style={theme === t.key ? { background: 'var(--primary)', color: '#fff', border: 'none' } : {}}
                  onClick={() => handleTheme(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <h1 className="page-title" style={{ fontSize: 20, marginTop: 12 }}>{art.title}</h1>
      {art.author && <div className="muted" style={{ marginBottom: 12 }}>{art.author}</div>}

      <div
        className="reader"
        ref={contentRef}
        style={{ fontSize }}
        onMouseUp={handleTextInteraction}
        onTouchEnd={() => setTimeout(handleTextInteraction, 30)}
        dangerouslySetInnerHTML={{ __html: art.content_html }}
      />

      {showResume && (
        <button className="resume-pill" onClick={resumeReading}>
          ▶ 继续上次进度（{Math.round(art.read_progress * 100)}%）
        </button>
      )}

      {showNotes && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3 style={{ margin: '0 0 8px' }}>我的批注</h3>
          {art.annotations.length === 0 && <div className="muted">还没有批注，划线后点「批注」即可记录。</div>}
          {art.annotations.map((a) => (
            <div key={a.id} style={{ borderBottom: '1px solid var(--border)', padding: '8px 0' }}>
              <div style={{ fontWeight: 600 }}>"{a.quote}"</div>
              {a.translation && <div className="muted">译：{a.translation}</div>}
              {a.note && <div>{a.note}</div>}
              <div className="muted" style={{ fontSize: 12 }}>
                上下文：…{a.context_before.slice(-60)} 【{a.quote}】 {a.context_after.slice(0, 60)}…
              </div>
              <button className="btn btn-sm" onClick={() => contentRef.current && highlightAndScroll(contentRef.current, a.quote)}>
                定位
              </button>
            </div>
          ))}
        </div>
      )}

      {pop && (
        <SelectionPopover
          x={pop.x} y={pop.y}
          quote={pop.quote} before={pop.before} after={pop.after}
          positionRef={pop.positionRef}
          target={{ type: 'article', id }}
          onClose={() => setPop(null)}
          onSaved={() => { setPop(null); load(); }}
        />
      )}

      {wordPop && (
        <WordPopover
          x={wordPop.x} y={wordPop.y}
          word={wordPop.word} sentence={wordPop.sentence}
          target={{ type: 'article', id }}
          onClose={closeWordPop}
          onSaved={() => load()}
        />
      )}

      {celebrate && (
        <CelebrationModal
          title={celebrate.title}
          subtitle={celebrate.subtitle}
          onClose={() => setCelebrate(null)}
        />
      )}
    </div>
  );
}
