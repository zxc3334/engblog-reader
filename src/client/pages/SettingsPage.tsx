import { useEffect, useState } from 'react';
import { api } from '../api';

interface SettingsPayload {
  llm: { baseUrl: string; model: string; apiKeySet: boolean; apiKeyFromEnv: boolean };
  translate: { targetLang: string };
  tts: { provider: string; apiKeySet: boolean };
  bilibili: { cookieSet: boolean; cookieFromEnv: boolean };
}

export default function SettingsPage() {
  const [s, setS] = useState<SettingsPayload | null>(null);
  const [baseUrl, setBaseUrl] = useState('');
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [targetLang, setTargetLang] = useState('中文');
  const [cookie, setCookie] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    api<SettingsPayload>('/settings')
      .then((r) => {
        setS(r);
        setBaseUrl(r.llm.baseUrl);
        setModel(r.llm.model);
        setTargetLang(r.translate.targetLang);
      })
      .catch((e) => setError((e as Error).message));
  }, []);

  const save = async () => {
    setMsg('');
    setError('');
    try {
      await api('/settings', {
        method: 'PUT',
        body: { llm: { baseUrl, model, apiKey }, translate: { targetLang }, bilibili: { cookie } },
      });
      setApiKey('');
      setCookie('');
      setMsg('已保存');
      setS(await api<SettingsPayload>('/settings'));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const test = async () => {
    setTesting(true);
    setMsg('');
    setError('');
    try {
      const r = await api<{ ok: boolean; sample: string }>('/settings/test', { method: 'POST', body: {} });
      setMsg(`连接成功，示例翻译：${r.sample}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setTesting(false);
    }
  };

  if (!s) return <div className="loading">加载中…</div>;

  return (
    <div>
      <h1 className="page-title">设置</h1>
      <div className="card">
        <h3 style={{ margin: '0 0 12px' }}>LLM（翻译 / 对话 / Overview）</h3>
        <div className="form-row">
          <label>Base URL（OpenAI 兼容，建议含 /v1）</label>
          <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.deepseek.com/v1" />
        </div>
        <div className="form-row">
          <label>模型</label>
          <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="deepseek-chat" />
        </div>
        <div className="form-row">
          <label>
            API Key {s.llm.apiKeyFromEnv
              ? <span style={{ color: 'var(--ok)' }}>（已通过环境变量配置）</span>
              : s.llm.apiKeySet && <span style={{ color: 'var(--ok)' }}>（已设置，留空保持不变）</span>}
          </label>
          <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="sk-…" autoComplete="off" />
        </div>
        <div className="form-row">
          <label>翻译目标语言（文章划线翻译用）</label>
          <input value={targetLang} onChange={(e) => setTargetLang(e.target.value)} placeholder="中文" />
        </div>
        <div className="form-row">
          <label>
            B 站 Cookie（可选，获取 AI 字幕用）{s.bilibili.cookieFromEnv
              ? <span style={{ color: 'var(--ok)' }}>（已通过环境变量配置）</span>
              : s.bilibili.cookieSet && <span style={{ color: 'var(--ok)' }}>（已设置）</span>}
          </label>
          <input type="password" value={cookie} onChange={(e) => setCookie(e.target.value)} placeholder="SESSDATA=…; bili_jct=…" autoComplete="off" />
        </div>
        {error && <div className="error" style={{ marginBottom: 8 }}>{error}</div>}
        {msg && <div className="muted" style={{ marginBottom: 8, color: 'var(--ok)' }}>{msg}</div>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-primary" onClick={save}>保存</button>
          <button className="btn" onClick={test} disabled={testing}>{testing ? '测试中…' : '测试连接'}</button>
        </div>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <h3 style={{ margin: '0 0 8px' }}>说明</h3>
        <ul className="muted" style={{ paddingLeft: 18, lineHeight: 1.7 }}>
          <li>支持任意 OpenAI 兼容接口（DeepSeek / OpenAI / Kimi / Qwen / GLM 等）。</li>
          <li>API Key 与 Cookie 仅存服务端并加密，页面不回显明文。</li>
          <li>音标发音优先用预生成静态音频（运行 scripts/generate-ipa-audio.mjs 生成），否则朗读示例词。</li>
          <li>未配置 LLM Key 时，翻译 / 对话 / Overview 不可用；音标与文章阅读仍可用。</li>
        </ul>
      </div>
    </div>
  );
}
