import { useEffect, useMemo, useState, useRef } from 'react';
import { api } from '../api';
import { speak, speakPhoneme, speakPairSequence } from '../lib/speech';

interface IpaWordExample {
  word: string;
  ipa: string;
  zh: string;
}

interface IpaSymbol {
  id: string;
  symbol: string;
  category: '元音' | '辅音';
  subcategory: string;
  example: string;
  exampleIpa: string;
  phoneticName: string;
  note: string;
  mouthShape?: string;
  tongue?: string;
  voiced?: boolean;
  duration?: 'long' | 'short' | 'dip';
  words: IpaWordExample[];
  contrastPairId?: string;
  audioUrl?: string | null;
}

interface MinimalPairWord {
  wordA: string;
  ipaA: string;
  zhA: string;
  wordB: string;
  ipaB: string;
  zhB: string;
}

interface IpaMinimalPair {
  id: string;
  title: string;
  category: '元音对比' | '辅音对比';
  symbolA: string;
  symbolB: string;
  symbolIdA: string;
  symbolIdB: string;
  keyDifference: string;
  mouthTipA: string;
  mouthTipB: string;
  pairs: MinimalPairWord[];
}

export default function IpaPage() {
  const [symbols, setSymbols] = useState<IpaSymbol[]>([]);
  const [pairs, setPairs] = useState<IpaMinimalPair[]>([]);
  const [activeTab, setActiveTab] = useState<'all' | 'vowels' | 'consonants' | 'pairs'>('all');
  const [subFilter, setSubFilter] = useState<string>('all');
  const [pairFilter, setPairFilter] = useState<'all' | '元音对比' | '辅音对比'>('all');
  const [selectedSymbol, setSelectedSymbol] = useState<IpaSymbol | null>(null);
  const [playingPairKey, setPlayingPairKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const audioInstanceRef = useRef<HTMLAudioElement | null>(null);
  const modalContentRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  // 组件卸载时清理音频实例
  useEffect(() => {
    return () => {
      if (audioInstanceRef.current) {
        audioInstanceRef.current.pause();
        audioInstanceRef.current.src = '';
        audioInstanceRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    api<{ symbols: IpaSymbol[]; pairs: IpaMinimalPair[] }>('/ipa')
      .then((r) => {
        setSymbols(r.symbols || []);
        setPairs(r.pairs || []);
        setLoading(false);
      })
      .catch((e) => {
        setError((e as Error).message);
        setLoading(false);
      });
  }, []);

  // 监听 Escape 键退出详情 Modal + Focus Trap
  useEffect(() => {
    if (!selectedSymbol) {
      // Modal 关闭时恢复焦点到触发元素
      if (triggerRef.current) {
        triggerRef.current.focus();
        triggerRef.current = null;
      }
      return;
    }

    // Modal 打开时记录触发元素并聚焦到 Modal 内第一个可聚焦元素
    triggerRef.current = document.activeElement as HTMLElement;
    requestAnimationFrame(() => {
      if (modalContentRef.current) {
        const firstFocusable = modalContentRef.current.querySelector<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        firstFocusable?.focus();
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSymbol(null);
        return;
      }

      if (e.key === 'Tab' && modalContentRef.current) {
        const focusableElements = modalContentRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusableElements.length === 0) return;

        const first = focusableElements[0];
        const last = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedSymbol]);

  const playPhoneme = (s: IpaSymbol, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (audioInstanceRef.current) {
      audioInstanceRef.current.pause();
      audioInstanceRef.current.src = '';
      audioInstanceRef.current = null;
    }
    if (s.audioUrl) {
      const a = new Audio(s.audioUrl);
      audioInstanceRef.current = a;
      a.play().catch(() => speakPhoneme(s.symbol, s.phoneticName));
    } else {
      speakPhoneme(s.symbol, s.phoneticName);
    }
  };

  const playWord = (word: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    speak(word);
  };

  const playPair = (pairKey: string, wordA: string, wordB: string) => {
    setPlayingPairKey(pairKey);
    speakPairSequence(wordA, wordB, () => {
      setPlayingPairKey(null);
    });
  };

  // 过滤展示的音标卡片
  const filteredSymbols = useMemo(() => {
    let list = symbols;
    if (activeTab === 'vowels') {
      list = symbols.filter((s) => s.category === '元音');
    } else if (activeTab === 'consonants') {
      list = symbols.filter((s) => s.category === '辅音');
    }

    if (subFilter !== 'all') {
      if (subFilter === 'voiced') {
        list = list.filter((s) => s.voiced === true);
      } else if (subFilter === 'unvoiced') {
        list = list.filter((s) => s.voiced === false);
      } else if (subFilter === 'long') {
        list = list.filter((s) => s.duration === 'long');
      } else if (subFilter === 'short') {
        list = list.filter((s) => s.duration === 'short');
      } else if (subFilter === 'dip') {
        list = list.filter((s) => s.duration === 'dip');
      } else {
        list = list.filter((s) => s.subcategory.includes(subFilter));
      }
    }
    return list;
  }, [symbols, activeTab, subFilter]);

  // 过滤对比卡片
  const filteredPairs = useMemo(() => {
    if (pairFilter === 'all') return pairs;
    return pairs.filter((p) => p.category === pairFilter);
  }, [pairs, pairFilter]);

  const openPairModal = (pairId: string) => {
    setSelectedSymbol(null);
    setActiveTab('pairs');
    setTimeout(() => {
      const el = document.getElementById(`pair-${pairId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  };

  if (loading) return <div className="loading">加载国际音标库…</div>;
  if (error)   return <div className="error">{error}</div>;

  return (
    <div className="ipa-page-container">
      <div style={{ marginBottom: 12 }}>
        <h1 className="page-title" style={{ margin: 0 }}>国际音标 (48 IPA) 与易混辨音</h1>
        <p className="muted" style={{ marginTop: 4, fontSize: 13 }}>
          💡 点击卡片发纯音标音并展开代表单词，进入「易混对比」进行 A/B 盲听辨音训练。
        </p>
      </div>

      {/* 顶部主分类导航 */}
      <div className="ipa-tab-bar">
        <button
          className={`ipa-tab-btn ${activeTab === 'all' ? 'active' : ''}`}
          onClick={() => { setActiveTab('all'); setSubFilter('all'); }}
        >
          全部 48 音标
        </button>
        <button
          className={`ipa-tab-btn ${activeTab === 'vowels' ? 'active' : ''}`}
          onClick={() => { setActiveTab('vowels'); setSubFilter('all'); }}
        >
          元音 (20)
        </button>
        <button
          className={`ipa-tab-btn ${activeTab === 'consonants' ? 'active' : ''}`}
          onClick={() => { setActiveTab('consonants'); setSubFilter('all'); }}
        >
          辅音 (24)
        </button>
        <button
          className={`ipa-tab-btn ${activeTab === 'pairs' ? 'active' : ''}`}
          onClick={() => setActiveTab('pairs')}
          style={{ position: 'relative' }}
        >
          ⚡ 易混对比 (Minimal Pairs)
          <span className="tab-pill-badge">{pairs.length}组</span>
        </button>
      </div>

      {/* 二级子筛选 Pills */}
      {activeTab === 'vowels' && (
        <div className="ipa-sub-filters">
          <button className={`btn btn-sm ${subFilter === 'all' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('all')}>全部元音</button>
          <button className={`btn btn-sm ${subFilter === '前元音' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('前元音')}>前元音</button>
          <button className={`btn btn-sm ${subFilter === '中元音' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('中元音')}>中元音</button>
          <button className={`btn btn-sm ${subFilter === '后元音' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('后元音')}>后元音</button>
          <button className={`btn btn-sm ${subFilter === '双元音' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('双元音')}>双元音</button>
          <button className={`btn btn-sm ${subFilter === 'long' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('long')}>长元音</button>
          <button className={`btn btn-sm ${subFilter === 'short' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('short')}>短元音</button>
        </div>
      )}

      {activeTab === 'consonants' && (
        <div className="ipa-sub-filters">
          <button className={`btn btn-sm ${subFilter === 'all' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('all')}>全部辅音</button>
          <button className={`btn btn-sm ${subFilter === 'unvoiced' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('unvoiced')}>清辅音 (不震动)</button>
          <button className={`btn btn-sm ${subFilter === 'voiced' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('voiced')}>浊辅音 (声带振动)</button>
          <button className={`btn btn-sm ${subFilter === '爆破音' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('爆破音')}>爆破音</button>
          <button className={`btn btn-sm ${subFilter === '摩擦音' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('摩擦音')}>摩擦音</button>
          <button className={`btn btn-sm ${subFilter === '破擦音' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('破擦音')}>破擦音</button>
          <button className={`btn btn-sm ${subFilter === '鼻音' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('鼻音')}>鼻音</button>
          <button className={`btn btn-sm ${subFilter === '边音' ? 'btn-primary' : ''}`} onClick={() => setSubFilter('边音')}>边音/近音</button>
        </div>
      )}

      {activeTab === 'pairs' && (
        <div className="ipa-sub-filters">
          <button className={`btn btn-sm ${pairFilter === 'all' ? 'btn-primary' : ''}`} onClick={() => setPairFilter('all')}>全部易混对 ({pairs.length})</button>
          <button className={`btn btn-sm ${pairFilter === '元音对比' ? 'btn-primary' : ''}`} onClick={() => setPairFilter('元音对比')}>元音易混 (5组)</button>
          <button className={`btn btn-sm ${pairFilter === '辅音对比' ? 'btn-primary' : ''}`} onClick={() => setPairFilter('辅音对比')}>辅音易混 (6组)</button>
        </div>
      )}

      {/* ── 视图 1：48 音标卡片网格 ── */}
      {activeTab !== 'pairs' && (
        <div className="ipa-grid">
          {filteredSymbols.map((s) => (
            <div
              className="card ipa-card"
              key={s.id}
              onClick={() => setSelectedSymbol(s)}
            >
              {/* 卡片头部 */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <span className="ipa-type-badge">
                  {s.subcategory}
                </span>
                <button
                  className="ipa-audio-btn"
                  onClick={(e) => playPhoneme(s, e)}
                  title="播放音标纯发音"
                >
                  🔊
                </button>
              </div>

              {/* 大字音标符号 */}
              <div className="ipa-symbol-display">
                /{s.symbol}/
              </div>

              {/* 属性徽章 */}
              <div style={{ display: 'flex', gap: 4, justifyContent: 'center', marginBottom: 8 }}>
                {s.voiced !== undefined && (
                  <span className={`ipa-feature-pill ${s.voiced ? 'voiced' : 'unvoiced'}`}>
                    {s.voiced ? '浊辅音' : '清辅音'}
                  </span>
                )}
                {s.duration && (
                  <span className={`ipa-feature-pill duration-${s.duration}`}>
                    {s.duration === 'long' ? '长音 ː' : s.duration === 'short' ? '短音' : '双元音'}
                  </span>
                )}
                {s.contrastPairId && (
                  <span className="ipa-feature-pill contrast" title="包含易混对比组">
                    ⚡ 易混对
                  </span>
                )}
              </div>

              {/* 默认示例单词预览 */}
              <div className="ipa-example-preview">
                <span className="example-word">{s.example}</span>
                <span className="example-ipa">{s.exampleIpa}</span>
              </div>

              <div className="ipa-card-footer">
                点击展开 {s.words?.length || 4} 个常见例词 & 发音口型 →
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── 视图 2：⚡ 易混对比卡片 (Minimal Pairs) ── */}
      {activeTab === 'pairs' && (
        <div className="ipa-pairs-list">
          {filteredPairs.map((pair) => (
            <div className="card ipa-pair-card" key={pair.id} id={`pair-${pair.id}`}>
              {/* 对比卡片标题栏 */}
              <div className="pair-card-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--text)' }}>
                    {pair.title}
                  </h3>
                  <span className="pair-category-badge">{pair.category}</span>
                </div>
                <div className="pair-diff-tag">
                  🎯 辨音核心：{pair.keyDifference}
                </div>
              </div>

              {/* 左右音标对比面板 */}
              <div className="pair-battle-grid">
                {/* 左音标 A */}
                <div className="pair-side pair-side-a">
                  <div className="pair-side-top">
                    <span className="pair-symbol">/{pair.symbolA}/</span>
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => speakPhoneme(pair.symbolA)}
                      style={{ padding: '3px 10px', fontSize: 13 }}
                    >
                      🔊 听纯发音
                    </button>
                  </div>
                  <div className="pair-mouth-tip">
                    👄 {pair.mouthTipA}
                  </div>
                </div>

                {/* VS 分割 */}
                <div className="pair-vs-badge">VS</div>

                {/* 右音标 B */}
                <div className="pair-side pair-side-b">
                  <div className="pair-side-top">
                    <span className="pair-symbol">/{pair.symbolB}/</span>
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => speakPhoneme(pair.symbolB)}
                      style={{ padding: '3px 10px', fontSize: 13 }}
                    >
                      🔊 听纯发音
                    </button>
                  </div>
                  <div className="pair-mouth-tip">
                    👄 {pair.mouthTipB}
                  </div>
                </div>
              </div>

              {/* 对比词列表 */}
              <div className="pair-words-table-wrap">
                <div className="pair-words-table-header">
                  <span>对照词 A</span>
                  <span style={{ textAlign: 'center' }}>🎧 A/B 连播</span>
                  <span style={{ textAlign: 'right' }}>对照词 B</span>
                </div>

                {pair.pairs.map((w, idx) => {
                  const pairKey = `${pair.id}-${idx}`;
                  const isPlaying = playingPairKey === pairKey;

                  return (
                    <div className="pair-word-row" key={idx}>
                      {/* 词 A */}
                      <div className="pair-word-col word-col-a">
                        <button
                          className="btn-word-audio"
                          onClick={() => playWord(w.wordA)}
                          title="点击发音"
                        >
                          🔊 <strong style={{ fontSize: 15 }}>{w.wordA}</strong>
                        </button>
                        <span className="word-ipa">{w.ipaA}</span>
                        <span className="word-zh">{w.zhA}</span>
                      </div>

                      {/* 中间 A/B 连播按钮 */}
                      <div className="pair-play-center">
                        <button
                          className={`btn-play-pair ${isPlaying ? 'playing' : ''}`}
                          onClick={() => playPair(pairKey, w.wordA, w.wordB)}
                          title="先播 A 再播 B，听细微辨音差异"
                        >
                          {isPlaying ? '⚡ 对比中…' : '▶ A/B 辨音'}
                        </button>
                      </div>

                      {/* 词 B */}
                      <div className="pair-word-col word-col-b">
                        <button
                          className="btn-word-audio"
                          onClick={() => playWord(w.wordB)}
                          title="点击发音"
                        >
                          🔊 <strong style={{ fontSize: 15 }}>{w.wordB}</strong>
                        </button>
                        <span className="word-ipa">{w.ipaB}</span>
                        <span className="word-zh">{w.zhB}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── 音标详情弹窗 (Phoneme Detail Modal) ── */}
      {selectedSymbol && (
        <div
          className="ipa-modal-overlay"
          onClick={() => setSelectedSymbol(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ipa-modal-title"
        >
          <div ref={modalContentRef} className="ipa-modal-content card" onClick={(e) => e.stopPropagation()}>
            <div className="ipa-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span id="ipa-modal-title" className="modal-big-symbol">/{selectedSymbol.symbol}/</span>
                <div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span className="ipa-type-badge">{selectedSymbol.subcategory}</span>
                    {selectedSymbol.voiced !== undefined && (
                      <span className={`ipa-feature-pill ${selectedSymbol.voiced ? 'voiced' : 'unvoiced'}`}>
                        {selectedSymbol.voiced ? '浊辅音' : '清辅音'}
                      </span>
                    )}
                    {selectedSymbol.duration && (
                      <span className={`ipa-feature-pill duration-${selectedSymbol.duration}`}>
                        {selectedSymbol.duration === 'long' ? '长音 ː' : selectedSymbol.duration === 'short' ? '短音' : '双元音'}
                      </span>
                    )}
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                    音素助读：{selectedSymbol.phoneticName}
                  </div>
                </div>
              </div>
              <button
                className="btn-close-modal"
                onClick={() => setSelectedSymbol(null)}
                aria-label="关闭详情弹窗"
              >
                ×
              </button>
            </div>

            {/* 大号纯音标播放按钮 */}
            <div style={{ margin: '14px 0 16px', display: 'flex', gap: 8 }}>
              <button
                className="btn btn-primary btn-phoneme-large"
                onClick={() => playPhoneme(selectedSymbol)}
              >
                🔊 播放 /{selectedSymbol.symbol}/ 纯音标发音
              </button>
            </div>

            {/* 发音与口型要领 */}
            <div className="ipa-guide-section">
              <div className="guide-title">👄 发音要领与口型技巧</div>
              <div className="guide-body">{selectedSymbol.note}</div>
              {selectedSymbol.mouthShape && (
                <div className="guide-sub-item">
                  <span className="guide-label">唇形特征：</span>
                  <span>{selectedSymbol.mouthShape}</span>
                </div>
              )}
              {selectedSymbol.tongue && (
                <div className="guide-sub-item">
                  <span className="guide-label">舌位要点：</span>
                  <span>{selectedSymbol.tongue}</span>
                </div>
              )}
            </div>

            {/* 常见代表单词列表 */}
            <div className="ipa-words-section">
              <div className="guide-title">📖 常见代表单词与发音 ({selectedSymbol.words?.length || 0})</div>
              <div className="ipa-words-grid">
                {selectedSymbol.words?.map((w, i) => (
                  <div className="ipa-word-card" key={i} onClick={() => playWord(w.word)}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="modal-word-name">{w.word}</span>
                      <button className="btn-word-icon-play" title="播放发音" aria-label={`播放单词 ${w.word}`}>🔊</button>
                    </div>
                    <div className="modal-word-ipa">{w.ipa}</div>
                    <div className="modal-word-zh">{w.zh}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* 如果有关联的易混对比对，展示快捷跳转 */}
            {selectedSymbol.contrastPairId && (
              <div className="modal-contrast-banner">
                <div>
                  <div style={{ fontWeight: 600, color: '#1e40af', fontSize: 13 }}>⚡ 易混音标对比提示</div>
                  <div style={{ fontSize: 12, color: '#3b82f6', marginTop: 2 }}>
                    该音标有高频易混对比组，点击一键进入 A/B 辨音对比训练
                  </div>
                </div>
                <button
                  className="btn btn-sm btn-primary"
                  onClick={() => openPairModal(selectedSymbol.contrastPairId as string)}
                >
                  前往对比训练 →
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
