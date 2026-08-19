import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { speak } from '../lib/speech';

interface IpaSymbol {
  id: string;
  symbol: string;
  category: string;
  subcategory: string;
  example: string;
  exampleIpa: string;
  note?: string;
  audioUrl: string | null;
}

export default function IpaPage() {
  const [symbols, setSymbols] = useState<IpaSymbol[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ symbols: IpaSymbol[] }>('/ipa')
      .then((r) => setSymbols(r.symbols))
      .catch((e) => setError((e as Error).message));
  }, []);

  const groups = useMemo(() => {
    const cats = ['元音', '辅音'];
    return cats.map((cat) => ({ cat, items: symbols.filter((s) => s.category === cat) }));
  }, [symbols]);

  const play = (s: IpaSymbol) => {
    if (s.audioUrl) {
      const a = new Audio(s.audioUrl);
      a.play().catch(() => speak(s.example));
    } else {
      speak(s.example);
    }
  };

  if (error) return <div className="error">{error}</div>;
  if (symbols.length === 0) return <div className="loading">加载中…</div>;

  return (
    <div>
      <h1 className="page-title">音标卡片</h1>
      <p className="muted">
        共 {symbols.length} 个音标。点击卡片发音：有预生成静态音频则播放音频，否则朗读示例词。
      </p>
      {groups.map((g) => (
        <div className="ipa-group" key={g.cat}>
          <h2>{g.cat}</h2>
          <div className="ipa-grid">
            {g.items.map((s) => (
              <div className="ipa-card" key={s.id} onClick={() => play(s)}>
                <div className="ipa-symbol">/{s.symbol}/</div>
                <div className="ipa-example">{s.example}</div>
                <div className="muted">{s.subcategory}</div>
                {s.note && <div className="ipa-note">{s.note}</div>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
