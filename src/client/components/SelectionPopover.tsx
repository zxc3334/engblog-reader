import { useState } from 'react';
import { api } from '../api';
import { speak } from '../lib/speech';

interface Props {
  x: number;
  y: number;
  quote: string;
  before: string;
  after: string;
  positionRef: Record<string, unknown>;
  target: { type: 'article' | 'video'; id: number };
  targetLang?: string;
  onAsk?: () => void;
  onClose: () => void;
  onSaved?: () => void;
}

export default function SelectionPopover({
  x, y, quote, before, after, positionRef,
  target, targetLang, onAsk, onClose, onSaved,
}: Props) {
  const [mode, setMode] = useState<'menu' | 'translate' | 'note'>('menu');
  const [translation, setTranslation] = useState('');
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

  /** 今日日期字符串 YYYY-MM-DD，用于设置首次复习日期 */
  const todayStr = () => new Date().toISOString().slice(0, 10);

  const doSave = async (withTranslation = false) => {
    setSaving(true);
    setError('');
    try {
      await api('/annotations', {
        method: 'POST',
        body: {
          targetType: target.type,
          articleId: target.type === 'article' ? target.id : null,
          videoId: target.type === 'video' ? target.id : null,
          quote,
          contextBefore: before,
          contextAfter: after,
          positionRef,
          translation: withTranslation ? (translation || null) : null,
          note: note || null,
          reviewDue: todayStr(), // 保存即加入今日复习
        },
      });
      onClose();
      onSaved?.();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  const left = Math.max(8, Math.min(x, window.innerWidth - 260));
  const top  = Math.max(8, Math.min(y + 10, window.innerHeight - 260));

  return (
    <div className="selection-popover" style={{ left, top }}>
      {mode === 'menu' && (
        <div className="row">
          <button onClick={doTranslate}>翻译</button>
          <button onClick={() => setMode('note')}>批注</button>
          <button onClick={() => speak(quote)}>朗读</button>
          {onAsk && <button onClick={onAsk}>问 AI</button>}
          <button onClick={onClose}>×</button>
        </div>
      )}
      {mode === 'translate' && (
        <div>
          <div className="row">
            <button onClick={() => setMode('menu')}>←</button>
            <button onClick={() => setMode('note')}>写批注</button>
            {translation && !saving && (
              <button
                onClick={() => doSave(true)}
                title="保存划线 + 译文，今日加入复习"
                style={{ background: 'rgba(37,99,235,0.7)' }}
              >
                ✓ 存+复习
              </button>
            )}
            <button onClick={onClose}>×</button>
          </div>
          {loading && <div className="muted" style={{ marginTop: 8 }}>翻译中…</div>}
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
          <textarea
            placeholder="写下你的批注…（保存后含完整上下文 + 加入今日复习）"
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
            <button onClick={() => doSave(!!translation)} disabled={saving}>
              {saving ? '保存中…' : '保存批注'}
            </button>
            <button onClick={onClose}>取消</button>
          </div>
        </div>
      )}
    </div>
  );
}
