import { useEffect, useRef, useState, useCallback } from 'react';
import { api } from '../api';
import { getSelectionInfo } from '../lib/selection';
import SelectionPopover from '../components/SelectionPopover';

interface Segment {
  id: number;
  seq: number;
  start: number;
  end: number;
  text_en: string;
  text_zh: string;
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
  const [pop, setPop] = useState<{
    x: number; y: number; quote: string; before: string; after: string; positionRef: Record<string, unknown>;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const isSeekingRef = useRef(false);
  const lastAutoPausedSeqRef = useRef<number | null>(null);

  const load = () =>
    api<PodcastDetail>(`/podcasts/${id}`)
      .then((p) => {
        setPodcast(p);
      })
      .catch((e) => setError((e as Error).message));

  useEffect(() => {
    load();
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
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <a href="#/podcasts" className="btn btn-sm">← 返回播客库</a>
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
          return (
            <div
              key={s.id}
              data-podcast-seq={s.seq}
              className={`podcast-segment ${isActive ? 'active' : ''}`}
              onClick={() => jumpToSegment(s.seq)}
            >
              <div className="podcast-seg-time">{fmtTime(s.start)}</div>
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
          onClose={() => setPop(null)}
          onSaved={() => {
            setPop(null);
          }}
        />
      )}
    </div>
  );
}
