import { useEffect, useState } from 'react';
import { api } from '../api';
import { speak } from '../lib/speech';

interface Props {
  x: number;
  y: number;
  word: string;
  sentence: string;
  target: { type: 'article' | 'video'; id: number };
  onClose: () => void;
  onSaved?: () => void;
}

interface DictInfo {
  phonetic: string;
  pos: string;
  definition: string;
}

/** 点词即查弹窗：优先用 LLM 结合上下文解词（失败降级免费词典），窄屏下 CSS 降级为底部上滑卡片 */
export default function WordPopover({ x, y, word, sentence, target, onClose, onSaved }: Props) {
  const [dict, setDict] = useState<DictInfo | null>(null);
  const [dictFailed, setDictFailed] = useState(false);
  const [phonetic, setPhonetic] = useState('');
  const [translation, setTranslation] = useState('');
  const [loadingMeaning, setLoadingMeaning] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let on = true;
    // 音标单独从免费词典取（轻量、不依赖 Key）
    fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data) => {
        if (!on || !Array.isArray(data) || data.length === 0) return;
        const e = data[0];
        const ph: string =
          e.phonetic || (e.phonetics ?? []).map((p: { text?: string }) => p.text).find(Boolean) || '';
        if (ph) setPhonetic(ph);
      })
      .catch(() => { /* 音标取不到不影响主流程 */ });
    return () => { on = false; };
  }, [word]);

  // 释义：优先 LLM 结合整句上下文解释（而非孤立的词典义项），失败降级免费词典首条释义
  useEffect(() => {
    let on = true;
    (async () => {
      try {
        const r = await api<{ meaning: string; pos: string; translation: string }>('/word', {
          method: 'POST',
          body: { word, sentence },
        });
        if (!on) return;
        setDict({ phonetic: '', pos: r.pos, definition: r.meaning });
        if (r.translation) setTranslation(r.translation);
      } catch {
        if (!on) return;
        try {
          const res = await fetch(
            `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`,
          );
          const data = res.ok ? await res.json() : null;
          if (!on) return;
          if (Array.isArray(data) && data.length > 0) {
            const m = data[0].meanings?.[0];
            setDict({
              phonetic: '',
              pos: m?.partOfSpeech || '',
              definition: m?.definitions?.[0]?.definition || '',
            });
          } else {
            setDictFailed(true);
          }
        } catch {
          if (on) setDictFailed(true);
        }
      } finally {
        if (on) setLoadingMeaning(false);
      }
    })();
    return () => { on = false; };
  }, [word, sentence]);

  const doTranslateSentence = async () => {
    setError('');
    try {
      const res = await api<{ translation: string }>('/translate', {
        method: 'POST',
        body: { text: sentence },
      });
      setTranslation(res.translation);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const doSaveWord = async () => {
    setSaving(true);
    setError('');
    try {
      await api('/annotations', {
        method: 'POST',
        body: {
          targetType: target.type,
          articleId: target.type === 'article' ? target.id : null,
          videoId: target.type === 'video' ? target.id : null,
          quote: word,
          contextBefore: '',
          contextAfter: sentence,
          positionRef: { quote: word },
          translation: null,
          note: dict ? `${dict.pos ? dict.pos + '. ' : ''}${dict.definition}` : null,
          reviewDue: new Date().toISOString().slice(0, 10), // 生词直接进今日复习
        },
      });
      setSaved(true);
      onSaved?.();
      setTimeout(onClose, 600);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  const left = Math.max(8, Math.min(x, window.innerWidth - 280));
  const top = Math.max(8, Math.min(y + 10, window.innerHeight - 280));

  return (
    <div className="word-popover" style={{ left, top }}>
      <div className="word-popover-head">
        <span className="word-popover-word">{word}</span>
        {phonetic && <span className="word-popover-phonetic">{phonetic}</span>}
        <button onClick={onClose}>×</button>
      </div>

      {loadingMeaning && <div className="muted" style={{ margin: '6px 0' }}>正在结合上下文解释…</div>}
      {dictFailed && <div className="muted" style={{ margin: '6px 0' }}>释义暂不可用，仍可直接操作</div>}
      {dict?.definition && (
        <div className="word-popover-def">
          {dict.pos && <em className="word-popover-pos">{dict.pos}</em>}
          {dict.definition}
        </div>
      )}

      <div className="row">
        <button onClick={() => speak(word)}>朗读</button>
        {!translation && (
          <button onClick={doTranslateSentence}>整句翻译</button>
        )}
        <button onClick={doSaveWord} disabled={saving || saved}>
          {saved ? '✓ 已存' : saving ? '保存中…' : '存为生词'}
        </button>
      </div>

      {translation && <div className="word-popover-sentence">{translation}</div>}
      {error && <div className="error" style={{ marginTop: 6 }}>{error}</div>}
    </div>
  );
}
