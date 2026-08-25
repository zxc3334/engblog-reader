import { useEffect, useRef, useState, useCallback } from 'react';
import { api } from '../api';
import { getSelectionInfo } from '../lib/selection';
import { useReadingTimer, hasCelebratedToday, markCelebrated } from '../lib/activity';
import SelectionPopover from '../components/SelectionPopover';
import ChatModal from '../components/ChatModal';
import CelebrationModal from '../components/CelebrationModal';

interface Segment {
  id: number;
  seq: number;
  start: number;
  end: number;
  text_en: string;
  text_zh: string;
}

interface OverviewChapter {
  title: string;
  start: number;
  end: number;
  summary: string[];
  keyQuotes: { text: string; start: number; end: number }[];
}

interface Annotation {
  id: number;
  quote: string;
  context_before: string;
  context_after: string;
  position_ref: string | null;
  translation: string | null;
  note: string | null;
  tag: string | null;
  created_at: string;
}

interface PodcastDetail {
  id: number;
  title: string;
  show_name: string;
  audio_url: string;
  cover_url: string | null;
  duration: number;
  description: string;
  segments: Segment[];
  annotations: Annotation[];
  listen_progress: number;
  listen_segment_seq: number;
  finished_at: string | null;
  overview: string | null;
}

function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export default function PodcastReaderPage({ id }: { id: number }) {
  const [podcast, setPodcast] = useState<PodcastDetail | null>(null);
  const [error, setError] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activeSeq, setActiveSeq] = useState(0);
  const [bilingual, setBilingual] = useState<'both' | 'en' | 'zh'>('both');
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [loopCurrentSentence, setLoopCurrentSentence] = useState(false);
  const [autoPause, setAutoPause] = useState(false);
  const [showResume, setShowResume] = useState(false);
  const [celebrate, setCelebrate] = useState<{ title: string; subtitle: string } | null>(null);
  const [translating, setTranslating] = useState(false);
  const [translateMsg, setTranslateMsg] = useState('');
  const [tab, setTab] = useState<'transcript' | 'overview' | 'notes'>('transcript');
  const [chat, setChat] = useState<{ context: string } | null>(null);
  const [highlightSeq, setHighlightSeq] = useState<number | null>(null);
  const [overviewGenerating, setOverviewGenerating] = useState(false);
  const [overviewChapters, setOverviewChapters] = useState<OverviewChapter[]>([]);
  const [pop, setPop] = useState<{
    x: number; y: number; quote: string; before: string; after: string; positionRef: Record<string, unknown>;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const isSeekingRef = useRef(false);
  const lastAutoPausedSeqRef = useRef<number | null>(null);
  const progressReportTimerRef = useRef<number | null>(null);
  const lastReportedProgressRef = useRef(0);
  const lastReportedSeqRef = useRef(0);
  const finishedRef = useRef(false);

  const load = () =>
    api<PodcastDetail>(`/podcasts/${id}`)
      .then((p) => {
        setPodcast(p);
        finishedRef.current = !!p.finished_at;
        // 如果有收听进度且未完成，显示"继续上次收听"按钮
        setShowResume(p.listen_progress > 0.02 && p.listen_progress < 0.95 && !p.finished_at);
        if (p.listen_segment_seq > 0) {
          setActiveSeq(p.listen_segment_seq);
        }
        // 解析 overview
        if (p.overview) {
          try {
            setOverviewChapters(JSON.parse(p.overview));
          } catch {
            setOverviewChapters([]);
          }
        } else {
          setOverviewChapters([]);
        }
      })
      .catch((e) => setError((e as Error).message));

  useEffect(() => {
    load();
  }, [id]);

  // 打卡计入 Streak
  useReadingTimer(!!podcast && !error, (days) =>
    setCelebrate({
      title: '今日目标达成！',
      subtitle: days > 0 ? `已连续学习 ${days} 天，明天继续～` : '明天继续保持哦～',
    }),
  );

  // 定时上报收听进度（每 8 秒）
  const reportProgress = useCallback(async (progress: number, segmentSeq: number) => {
    if (Math.abs(progress - lastReportedProgressRef.current) < 0.01 && segmentSeq === lastReportedSeqRef.current) return;
    lastReportedProgressRef.current = progress;
    lastReportedSeqRef.current = segmentSeq;
    try {
      const res = await api<{ finished: boolean }>(`/podcasts/${id}/progress`, {
        method: 'PATCH',
        body: { progress, segmentSeq },
      });
      // 收听进度 >= 95% 触发庆祝（每日一次）
      if (progress >= 0.95 && !finishedRef.current) {
        finishedRef.current = true;
        if (!hasCelebratedToday()) {
          markCelebrated();
          setCelebrate({ title: '听完这期播客了！', subtitle: '积少成多，继续保持～' });
        }
      }
      if (res.finished && !finishedRef.current) {
        finishedRef.current = true;
        if (!hasCelebratedToday()) {
          markCelebrated();
          setCelebrate({ title: '听完这期播客了！', subtitle: '积少成多，继续保持～' });
        }
      }
    } catch {
      /* 进度上报失败可忽略 */
    }
  }, [id]);

  // 更新 MediaSession (支持手机锁屏后台播放控制)
  useEffect(() => {
    if (!podcast || typeof window === 'undefined' || !('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: podcast.title,
      artist: podcast.show_name || 'Subway English Tech Podcast',
      album: 'Subway English',
      artwork: podcast.cover_url ? [{ src: podcast.cover_url, sizes: '512x512', type: 'image/png' }] : [],
    });

    navigator.mediaSession.setActionHandler('play', () => {
      audioRef.current?.play();
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      audioRef.current?.pause();
    });
    navigator.mediaSession.setActionHandler('seekbackward', () => {
      seekDelta(-5);
    });
    navigator.mediaSession.setActionHandler('seekforward', () => {
      seekDelta(5);
    });
  }, [podcast]);

  const seekDelta = (delta: number) => {
    if (!audioRef.current) return;
    lastAutoPausedSeqRef.current = null;
    audioRef.current.currentTime = Math.max(0, Math.min(audioRef.current.duration || 99999, audioRef.current.currentTime + delta));
  };

  const jumpToSegment = (seq: number) => {
    if (!podcast || !audioRef.current) return;
    const seg = podcast.segments.find((s) => s.seq === seq);
    if (!seg) return;
    lastAutoPausedSeqRef.current = null;
    audioRef.current.currentTime = seg.start;
    audioRef.current.play().catch(() => {});
    setActiveSeq(seq);
    scrollToSeq(seq);
  };

  const scrollToSeq = (seq: number) => {
    const el = document.querySelector(`[data-podcast-seq="${seq}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleTimeUpdate = () => {
    if (!audioRef.current || !podcast || isSeekingRef.current) return;
    const t = audioRef.current.currentTime;
    setCurrentTime(t);

    const segs = podcast.segments;
    let foundSeq = activeSeq;
    for (let i = 0; i < segs.length; i++) {
      if (t >= segs[i].start && t <= segs[i].end + 0.3) {
        foundSeq = segs[i].seq;
        break;
      }
    }

    // 单句循环 (A-B Loop)
    if (loopCurrentSentence) {
      const curSeg = segs.find((s) => s.seq === activeSeq);
      if (curSeg && t >= curSeg.end) {
        audioRef.current.currentTime = curSeg.start;
        return;
      }
    }

    // 句末停顿 (Auto-Pause)
    if (autoPause && !loopCurrentSentence) {
      const curSeg = segs.find((s) => s.seq === activeSeq);
      if (curSeg && t >= curSeg.end && lastAutoPausedSeqRef.current !== activeSeq) {
        lastAutoPausedSeqRef.current = activeSeq;
        audioRef.current.pause();
        setIsPlaying(false);
      }
    }

    if (foundSeq !== activeSeq) {
      setActiveSeq(foundSeq);
      scrollToSeq(foundSeq);
      lastAutoPausedSeqRef.current = null;
    }

    // 定时上报进度（在 timeUpdate 中节流，每 8 秒一次）
    const totalDuration = audioRef.current.duration || podcast.duration || 1;
    const progress = Math.min(1, t / totalDuration);
    if (progressReportTimerRef.current) window.clearTimeout(progressReportTimerRef.current);
    progressReportTimerRef.current = window.setTimeout(() => {
      void reportProgress(progress, foundSeq);
    }, 8000);
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      lastAutoPausedSeqRef.current = null;
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  const handleRateChange = (rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  };

  // 继续上次收听
  const resumeListening = () => {
    if (!podcast || !audioRef.current) return;
    const targetSeq = podcast.listen_segment_seq || 0;
    const seg = podcast.segments.find((s) => s.seq === targetSeq);
    if (seg) {
      audioRef.current.currentTime = seg.start;
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
      setActiveSeq(targetSeq);
      scrollToSeq(targetSeq);
    } else {
      // 找不到对应句子，按进度百分比跳转
      const totalDur = audioRef.current.duration || podcast.duration || 1;
      audioRef.current.currentTime = podcast.listen_progress * totalDur;
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
    }
    setShowResume(false);
  };

  // 键盘快捷键
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // 焦点在表单元素时不拦截
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          seekDelta(-5);
          break;
        case 'ArrowRight':
          e.preventDefault();
          seekDelta(5);
          break;
        case 'ArrowUp': {
          e.preventDefault();
          if (!podcast) break;
          const segs = podcast.segments;
          const idx = segs.findIndex((s) => s.seq === activeSeq);
          if (idx > 0) jumpToSegment(segs[idx - 1].seq);
          break;
        }
        case 'ArrowDown': {
          e.preventDefault();
          if (!podcast) break;
          const segs = podcast.segments;
          const idx = segs.findIndex((s) => s.seq === activeSeq);
          if (idx >= 0 && idx < segs.length - 1) jumpToSegment(segs[idx + 1].seq);
          break;
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPlaying, podcast, activeSeq]);

  // 清理进度上报定时器
  useEffect(() => {
    return () => {
      if (progressReportTimerRef.current) window.clearTimeout(progressReportTimerRef.current);
    };
  }, []);

  const doTranslate = async () => {
    setTranslating(true);
    setTranslateMsg('');
    try {
      const res = await api<{ translated: number }>(`/podcasts/${id}/translate`, {
        method: 'POST',
        body: { targetLang: '中文' },
      });
      if (res.translated === 0) {
        setTranslateMsg('所有句子已有翻译');
      } else {
        setTranslateMsg(`已翻译 ${res.translated} 句`);
        await load();
        setBilingual('both');
      }
    } catch (e) {
      setTranslateMsg((e as Error).message);
    } finally {
      setTranslating(false);
    }
  };

  const checkSelection = () => {
    if (pop) return;
    const info = getSelectionInfo();
    if (!info) return;
    const sel = window.getSelection();
    let el = sel?.anchorNode?.parentElement as HTMLElement | null;
    while (el && !el.hasAttribute?.('data-podcast-seq')) el = el.parentElement;
    const seq = el ? Number(el.getAttribute('data-podcast-seq')) : activeSeq;
    const segs = podcast?.segments || [];
    const before = segs.slice(Math.max(0, seq - 2), seq).map((s) => s.text_en).join(' ');
    const after = segs.slice(seq + 1, seq + 3).map((s) => s.text_en).join(' ');

    setPop({
      x: info.rect.left + info.rect.width / 2,
      y: info.rect.bottom,
      quote: info.quote,
      before,
      after,
      positionRef: { seq, start: segs[seq]?.start, end: segs[seq]?.end, quote: info.quote },
    });
  };

  const askAi = () => {
    if (!pop || !podcast) return;
    const ctx = `播客标题：${podcast.title}\n\n上文：${pop.before}\n选中文本：${pop.quote}\n下文：${pop.after}`;
    setChat({ context: ctx });
    setPop(null);
  };

  const jumpToAnnotation = (ann: Annotation) => {
    let seq: number | null = null;
    if (ann.position_ref) {
      try {
        const ref = JSON.parse(ann.position_ref);
        if (typeof ref.seq === 'number') seq = ref.seq;
      } catch { /* ignore */ }
    }
    if (seq == null) {
      // fallback: 找包含 quote 的 segment
      const seg = podcast?.segments.find((s) => s.text_en.includes(ann.quote));
      if (seg) seq = seg.seq;
    }
    if (seq != null) {
      jumpToSegment(seq);
      setHighlightSeq(seq);
      window.setTimeout(() => setHighlightSeq(null), 4000);
    }
  };

  // 按 seq 建立批注索引
  const annotationsBySeq = (() => {
    const map = new Map<number, Annotation[]>();
    (podcast?.annotations || []).forEach((ann) => {
      let seq: number | null = null;
      if (ann.position_ref) {
        try {
          const ref = JSON.parse(ann.position_ref);
          if (typeof ref.seq === 'number') seq = ref.seq;
        } catch { /* ignore */ }
      }
      if (seq != null) {
        if (!map.has(seq)) map.set(seq, []);
        map.get(seq)!.push(ann);
      }
    });
    return map;
  })();

  if (error)   return <div className="error">{error}</div>;
  if (!podcast) return <div className="loading">加载播客中…</div>;

  return (
    <div className="podcast-reader-container">
      {/* 隐藏的 HTML5 Audio 标签 */}
      <audio
        ref={audioRef}
        src={podcast.audio_url}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={() => {
          if (audioRef.current) setDuration(audioRef.current.duration);
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
      />

      {/* 顶部标题与出处 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <a href="#/podcasts" className="btn btn-sm">← 返回播客库</a>
        {podcast && podcast.segments.some((s) => !s.text_zh) && (
          <button className="btn btn-sm" onClick={doTranslate} disabled={translating}>
            {translating ? '翻译中…' : '生成中文翻译'}
          </button>
        )}
        <button className="btn btn-sm" onClick={() => setTab('notes')}>
          📝 批注 ({podcast.annotations.length})
        </button>
        {translateMsg && <span className="muted" style={{ fontSize: 12 }}>{translateMsg}</span>}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          {(['both', 'en', 'zh'] as const).map((mode) => (
            <button
              key={mode}
              className={`btn btn-sm ${bilingual === mode ? 'btn-primary' : ''}`}
              onClick={() => setBilingual(mode)}
            >
              {mode === 'both' ? '双语对照' : mode === 'en' ? '只看英文' : '只看中文'}
            </button>
          ))}
        </div>
      </div>

      <div className="card podcast-header-card" style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {podcast.cover_url ? (
            <img src={podcast.cover_url} alt="" className="podcast-thumb" style={{ width: 64, height: 64, borderRadius: 8 }} />
          ) : (
            <div className="podcast-thumb-placeholder" style={{ width: 64, height: 64, borderRadius: 8 }}>🎧</div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {podcast.title}
            </h1>
            <div className="muted" style={{ fontSize: 13 }}>
              {podcast.show_name || 'Tech Podcast'} · 共 {podcast.segments.length} 句
            </div>
            {podcast.description && (
              <div className="muted" style={{ fontSize: 12, marginTop: 4, opacity: 0.85 }}>
                {podcast.description}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tab 切换：逐字稿 / Overview / 批注 */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <button className={tab === 'transcript' ? 'btn btn-primary btn-sm' : 'btn btn-sm'} onClick={() => setTab('transcript')}>逐字稿</button>
        <button className={tab === 'overview' ? 'btn btn-primary btn-sm' : 'btn btn-sm'} onClick={() => setTab('overview')}>Overview</button>
        <button className={tab === 'notes' ? 'btn btn-primary btn-sm' : 'btn btn-sm'} onClick={() => setTab('notes')}>批注 ({podcast.annotations.length})</button>
      </div>

      {tab === 'transcript' && (
      <>
      {/* 继续上次收听按钮 */}
      {showResume && (
        <button className="resume-pill" onClick={resumeListening} style={{ marginBottom: 12 }}>
          ▶ 继续上次收听（{Math.round((podcast.listen_progress || 0) * 100)}%）
        </button>
      )}

      {/* 置顶音频控制面板 (Sticky Audio Bar) */}
      <div className="sticky-audio-bar">
        <div className="audio-progress-wrap">
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            onChange={(e) => {
              const val = Number(e.target.value);
              setCurrentTime(val);
              if (audioRef.current) audioRef.current.currentTime = val;
            }}
            className="audio-slider"
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#9ca3af', marginTop: 2 }}>
            <span>{fmtTime(currentTime)}</span>
            <span>{fmtTime(duration)}</span>
          </div>
        </div>

        <div className="audio-controls-row">
          <button className="btn btn-sm" onClick={() => seekDelta(-5)} title="后退5秒">
            ⏪ 5s
          </button>
          <button
            className="btn btn-primary btn-play-main"
            onClick={togglePlay}
            style={{ minWidth: 72, fontWeight: 700 }}
          >
            {isPlaying ? '⏸ 暂停' : '▶ 播放'}
          </button>
          <button className="btn btn-sm" onClick={() => seekDelta(5)} title="快进5秒">
            ⏩ 5s
          </button>

          {/* 影子跟读：单句循环 */}
          <button
            className={`btn btn-sm ${loopCurrentSentence ? 'btn-primary' : ''}`}
            onClick={() => {
              setLoopCurrentSentence((v) => !v);
              if (autoPause) setAutoPause(false);
            }}
            title="单句 A-B 循环跟读：反复播放当前句子直至掌握"
          >
            🔄 {loopCurrentSentence ? '单句循环中' : '单句循环'}
          </button>

          {/* 句末停顿 */}
          <button
            className={`btn btn-sm ${autoPause ? 'btn-primary' : ''}`}
            onClick={() => {
              setAutoPause((v) => !v);
              if (loopCurrentSentence) setLoopCurrentSentence(false);
            }}
            title="句末自动暂停：播放完一句自动暂停，留出开口复述时间"
          >
            ⏸ {autoPause ? '句末停顿中' : '句末停顿'}
          </button>

          {/* 倍速 */}
          <select
            value={playbackRate}
            onChange={(e) => handleRateChange(Number(e.target.value))}
            className="rate-select"
          >
            <option value={0.75}>0.75x 慢速</option>
            <option value={0.9}>0.9x 微慢</option>
            <option value={1.0}>1.0x 常速</option>
            <option value={1.25}>1.25x 进阶</option>
            <option value={1.5}>1.5x 极速</option>
          </select>
        </div>
      </div>

      {/* 歌词流逐字稿列表 */}
      <div
        className="card podcast-transcript-card"
        onMouseUp={checkSelection}
        onTouchEnd={() => setTimeout(checkSelection, 30)}
        style={{ marginTop: 12 }}
      >
        {podcast.segments.length === 0 && (
          <div className="loading">暂无时间戳逐字稿。</div>
        )}

        {podcast.segments.map((s) => {
          const isActive = s.seq === activeSeq;
          const isHighlighted = s.seq === highlightSeq;
          const segAnnotations = annotationsBySeq.get(s.seq);
          return (
            <div
              key={s.id}
              data-podcast-seq={s.seq}
              className={`podcast-segment ${isActive ? 'active' : ''} ${isHighlighted ? 'annotation-highlight' : ''}`}
              onClick={() => jumpToSegment(s.seq)}
              style={isHighlighted ? { animation: 'annotationFlash 4s ease-out' } : undefined}
            >
              <div className="podcast-seg-time">
                {fmtTime(s.start)}
                {segAnnotations && segAnnotations.length > 0 && (
                  <span style={{ marginLeft: 4, fontSize: 10, color: '#fbbf24' }} title={`${segAnnotations.length} 条批注`}>📝</span>
                )}
              </div>
              <div className="podcast-seg-text">
                {bilingual !== 'zh' && (
                  <div className="en-text" style={{ fontSize: 16, lineHeight: 1.5, fontWeight: isActive ? 600 : 400 }}>
                    {s.text_en}
                  </div>
                )}
                {bilingual !== 'en' && s.text_zh && (
                  <div className="zh-text" style={{ fontSize: 13, color: 'var(--muted)', marginTop: 3 }}>
                    {s.text_zh}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      </>
      )}

      {tab === 'notes' && (
        <div className="card">
          {podcast.annotations.length === 0 && <div className="muted">还没有批注，在逐字稿中划线即可批注。</div>}
          {podcast.annotations.map((a) => {
            let annSeq: number | null = null;
            if (a.position_ref) {
              try { const ref = JSON.parse(a.position_ref); if (typeof ref.seq === 'number') annSeq = ref.seq; } catch { /* ignore */ }
            }
            return (
              <div
                key={a.id}
                style={{ borderBottom: '1px solid var(--border)', padding: '8px 0', cursor: annSeq != null ? 'pointer' : 'default' }}
                onClick={() => { if (annSeq != null) jumpToAnnotation(a); }}
              >
                <div style={{ fontWeight: 600 }}>"{a.quote}"</div>
                {a.translation && <div className="muted">译：{a.translation}</div>}
                {a.note && <div>{a.note}</div>}
                <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                  {a.tag && <span style={{ marginRight: 6 }}>🏷️ {a.tag}</span>}
                  {annSeq != null && <span>📍 {fmtTime(podcast.segments.find(s => s.seq === annSeq)?.start || 0)}</span>}
                  <span style={{ marginLeft: 6 }}>{new Date(a.created_at).toLocaleDateString()}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'overview' && (
        <div>
          {overviewChapters.length === 0 && (
            <div style={{ textAlign: 'center', padding: '32px 0' }}>
              <div className="muted" style={{ marginBottom: 16 }}>暂无 Overview。点击下方按钮，AI 会把播客内容总结成若干章节。</div>
              <button
                className="btn btn-primary"
                onClick={async () => {
                  setOverviewGenerating(true);
                  try {
                    await api(`/podcasts/${id}/overview`, { method: 'POST', body: {} });
                    await load();
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setOverviewGenerating(false);
                  }
                }}
                disabled={overviewGenerating}
              >
                {overviewGenerating ? '生成中…' : '生成 Overview'}
              </button>
            </div>
          )}
          {overviewChapters.map((o, idx) => (
            <div key={idx} className="overview-chapter" onClick={() => { const seg = podcast.segments.find(s => s.start >= o.start); if (seg) jumpToSegment(seg.seq); }} style={{ cursor: 'pointer' }}>
              <div className="chapter-title">{fmtTime(o.start)} - {fmtTime(o.end)} · {o.title}</div>
              {o.summary.length > 0 && (
                <ul>{o.summary.map((x, i) => <li key={i}>{x}</li>)}</ul>
              )}
              {o.keyQuotes.map((q, i) => (
                <div key={i} className="quote">"{q.text}" <span className="muted">({fmtTime(q.start)})</span></div>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* 划词 Popover */}
      {pop && (
        <SelectionPopover
          x={pop.x}
          y={pop.y}
          quote={pop.quote}
          before={pop.before}
          after={pop.after}
          positionRef={pop.positionRef}
          target={{ type: 'podcast', id }}
          onAsk={askAi}
          onClose={() => setPop(null)}
          onSaved={() => {
            setPop(null);
            load();
          }}
        />
      )}

      {/* AI 问答 */}
      {chat && <ChatModal target={{ type: 'podcast', id }} context={chat.context} onClose={() => setChat(null)} />}

      {/* 庆祝弹窗 */}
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
