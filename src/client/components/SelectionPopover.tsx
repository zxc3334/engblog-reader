import { useState } from 'react';
import { api } from '../api';
import { speak } from '../lib/speech';

export type ScenarioTag = 'Standup' | 'CodeReview' | 'Architecture' | 'Tradeoff' | 'Communication' | 'General';

export const SCENARIO_TAG_LABELS: Record<ScenarioTag, { zh: string; icon: string }> = {
  Standup: { zh: '站会汇报', icon: '⏰' },
  CodeReview: { zh: '代码审查', icon: '🔍' },
  Architecture: { zh: '架构设计', icon: '🏛️' },
  Tradeoff: { zh: '技术权衡', icon: '⚖️' },
  Communication: { zh: '职场协作', icon: '💬' },
  General: { zh: '通用技术', icon: '📦' },
};

interface ChunkExplainResult {
  meaning: string;
  tag: ScenarioTag;
  sweExample: string;
  sweExampleZh: string;
  collocations: string[];
  tips: string;
}

interface Props {
  x: number;
  y: number;
  quote: string;
  before: string;
  after: string;
  positionRef: Record<string, unknown>;
  target: { type: 'article' | 'video' | 'podcast'; id: number };
  targetLang?: string;
  onAsk?: () => void;
  onClose: () => void;
  onSaved?: () => void;
}

export default function SelectionPopover({
  x, y, quote, before, after, positionRef,
  target, targetLang, onAsk, onClose, onSaved,
}: Props) {
  const [mode, setMode] = useState<'menu' | 'translate' | 'chunk' | 'note'>('menu');
  const [translation, setTranslation] = useState('');
  const [chunkResult, setChunkResult] = useState<ChunkExplainResult | null>(null);
  const [selectedTag, setSelectedTag] = useState<ScenarioTag>('General');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const doTranslate = async () => {
    setMode('translate');
    setLoading(true);
    setError('');
    try {
      const res = await api<{ translation: string }>('/translate', {
        method: 'POST',
        body: {
          text: quote,
          context: `${before}\n${after}`,
          ...(targetLang ? { targetLang } : {}),
        },
      });
      setTranslation(res.translation);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const doChunkExplain = async () => {
    setMode('chunk');
    setLoading(true);
    setError('');
    try {
      const res = await api<ChunkExplainResult>('/ai/chunk-explain', {
        method: 'POST',
        body: {
          chunk: quote,
          context: `${before} 【${quote}】 ${after}`,
        },
      });
      setChunkResult(res);
      if (res.tag) setSelectedTag(res.tag);
      if (res.meaning) setTranslation(res.meaning);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const todayStr = () => new Date().toISOString().slice(0, 10);

  const doSave = async (opts: { customTranslation?: string; customNote?: string; customTag?: ScenarioTag }) => {
    setSaving(true);
    setError('');
    const finalTrans = opts.customTranslation !== undefined ? opts.customTranslation : translation;
    const finalNote = opts.customNote !== undefined ? opts.customNote : note;
    const finalTag = opts.customTag || selectedTag;

    try {
      await api('/annotations', {
        method: 'POST',
        body: {
          targetType: target.type,
          articleId: target.type === 'article' ? target.id : null,
          videoId: target.type === 'video' ? target.id : null,
          podcastId: target.type === 'podcast' ? target.id : null,
          quote,
          contextBefore: before,
          contextAfter: after,
          positionRef,
          translation: finalTrans || null,
          note: finalNote || null,
          tag: finalTag,
          reviewDue: todayStr(), // 加入今日复习
        },
      });
      onClose();
      onSaved?.();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  const saveChunkParsed = () => {
    if (!chunkResult) return;
    const notesArr = [];
    if (chunkResult.sweExample) {
      notesArr.push(`💡 外企例句: ${chunkResult.sweExample}\n(${chunkResult.sweExampleZh})`);
    }
    if (chunkResult.collocations?.length) {
      notesArr.push(`🔗 地道搭配: ${chunkResult.collocations.join(' · ')}`);
    }
    if (chunkResult.tips) {
      notesArr.push(`📌 贴士: ${chunkResult.tips}`);
    }
    doSave({
      customTranslation: chunkResult.meaning,
      customNote: notesArr.join('\n\n'),
      customTag: selectedTag,
    });
  };

  const left = Math.max(8, Math.min(x, window.innerWidth - 300));
  const top  = Math.max(8, Math.min(y + 10, window.innerHeight - 340));

  return (
    <div className="selection-popover" style={{ left, top }}>
      {mode === 'menu' && (
        <div className="row">
          <button onClick={doChunkExplain} style={{ background: 'rgba(37,99,235,0.7)', fontWeight: 600 }}>💡 词块解析</button>
          <button onClick={doTranslate}>翻译</button>
          <button onClick={() => setMode('note')}>批注</button>
          <button onClick={() => speak(quote)}>朗读</button>
          {onAsk && <button onClick={onAsk}>问 AI</button>}
          <button onClick={onClose}>×</button>
        </div>
      )}

      {mode === 'chunk' && (
        <div style={{ maxHeight: '70vh', overflowY: 'auto' }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <button onClick={() => setMode('menu')}>←</button>
            <span style={{ fontWeight: 600, fontSize: 13 }}>💡 程序员词块解析</span>
            <button onClick={onClose}>×</button>
          </div>

          {loading && <div className="muted" style={{ marginTop: 12, textAlign: 'center', color: '#9ca3af' }}>AI 正在分析外企工作场景用法…</div>}
          {error && <div className="error" style={{ marginTop: 8 }}>{error}</div>}

          {chunkResult && !loading && (
            <div style={{ marginTop: 8 }}>
              {/* 释义 */}
              <div style={{ fontSize: 15, fontWeight: 700, color: '#60a5fa', marginBottom: 6 }}>
                {chunkResult.meaning}
              </div>

              {/* 场景标签选择 */}
              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 4 }}>适用工作场景：</div>
                <div className="row" style={{ gap: 4 }}>
                  {(Object.keys(SCENARIO_TAG_LABELS) as ScenarioTag[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`popover-tag-btn ${selectedTag === t ? 'active' : ''}`}
                      onClick={() => setSelectedTag(t)}
                    >
                      {SCENARIO_TAG_LABELS[t].icon} {SCENARIO_TAG_LABELS[t].zh}
                    </button>
                  ))}
                </div>
              </div>

              {/* 外企程序员例句 */}
              {chunkResult.sweExample && (
                <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 6, padding: '8px 10px', margin: '6px 0', fontSize: 13 }}>
                  <div style={{ color: '#93c5fd', lineHeight: 1.4 }}>“{chunkResult.sweExample}”</div>
                  {chunkResult.sweExampleZh && <div style={{ color: '#9ca3af', fontSize: 12, marginTop: 2 }}>{chunkResult.sweExampleZh}</div>}
                </div>
              )}

              {/* 搭配 */}
              {chunkResult.collocations?.length > 0 && (
                <div style={{ fontSize: 12, color: '#d1d5db', marginTop: 4 }}>
                  <span style={{ color: '#9ca3af' }}>搭配：</span>
                  {chunkResult.collocations.map((c, i) => (
                    <span key={i} style={{ background: 'rgba(255,255,255,0.1)', padding: '2px 6px', borderRadius: 4, marginRight: 4, display: 'inline-block', marginTop: 2 }}>
                      {c}
                    </span>
                  ))}
                </div>
              )}

              {/* 贴士 */}
              {chunkResult.tips && (
                <div style={{ fontSize: 12, color: '#fde047', marginTop: 6, opacity: 0.9 }}>
                  💡 {chunkResult.tips}
                </div>
              )}

              <div style={{ marginTop: 10, display: 'flex', gap: 6 }}>
                <button
                  onClick={saveChunkParsed}
                  disabled={saving}
                  style={{ background: '#2563eb', flex: 1, padding: '8px 0', fontWeight: 600 }}
                >
                  {saving ? '保存中…' : '✓ 存入词块库 + 今日复习'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {mode === 'translate' && (
        <div>
          <div className="row">
            <button onClick={() => setMode('menu')}>←</button>
            <button onClick={() => setMode('note')}>写批注</button>
            {translation && !saving && (
              <button
                onClick={() => doSave({ customTranslation: translation })}
                title="保存划线 + 译文，今日加入复习"
                style={{ background: 'rgba(37,99,235,0.7)' }}
              >
                ✓ 存+复习
              </button>
            )}
            <button onClick={onClose}>×</button>
          </div>
          {loading && <div className="muted" style={{ marginTop: 8, color: '#9ca3af' }}>翻译中…</div>}
          {error  && <div className="error" style={{ marginTop: 8 }}>{error}</div>}
          {translation && <div className="translation">{translation}</div>}
        </div>
      )}

      {mode === 'note' && (
        <div>
          <div className="row">
            <button onClick={() => setMode('menu')}>←</button>
            <span className="muted" style={{ alignSelf: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#9ca3af' }}>
              {quote.slice(0, 24)}
            </span>
          </div>

          <div style={{ margin: '6px 0' }}>
            <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 4 }}>选择场景标签：</div>
            <div className="row" style={{ gap: 4 }}>
              {(Object.keys(SCENARIO_TAG_LABELS) as ScenarioTag[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`popover-tag-btn ${selectedTag === t ? 'active' : ''}`}
                  onClick={() => setSelectedTag(t)}
                >
                  {SCENARIO_TAG_LABELS[t].icon} {SCENARIO_TAG_LABELS[t].zh}
                </button>
              ))}
            </div>
          </div>

          <textarea
            placeholder="写下你的批注或工作用法…（保存后含完整上下文 + 加入今日复习）"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {translation && (
            <div className="muted" style={{ marginTop: 4, fontSize: 12, color: '#9ca3af' }}>
              译文：{translation.slice(0, 60)}{translation.length > 60 ? '…' : ''}
            </div>
          )}
          {error && <div className="error" style={{ marginTop: 6 }}>{error}</div>}
          <div className="row" style={{ marginTop: 8 }}>
            <button onClick={() => doSave({ customTranslation: translation, customNote: note, customTag: selectedTag })} disabled={saving}>
              {saving ? '保存中…' : '保存词块'}
            </button>
            <button onClick={onClose}>取消</button>
          </div>
        </div>
      )}
    </div>
  );
}
