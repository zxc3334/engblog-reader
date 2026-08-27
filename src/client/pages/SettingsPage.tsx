import { useCallback, useEffect, useState } from 'react';
import { api, bilibiliApi } from '../api';
import type { BiliLoginStatus } from '../api';
import BilibiliQrModal from '../components/BilibiliQrModal';

interface SettingsPayload {
  llm: { baseUrl: string; model: string; apiKeySet: boolean; apiKeyFromEnv: boolean };
  translate: { targetLang: string };
  tts: { provider: string; apiKeySet: boolean };
  bilibili: { cookieSet: boolean; cookieFromEnv: boolean };
}

function fmtTime(t: string): string {
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? t : d.toLocaleString();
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

  // ── B 站账号状态 ──
  const [biliStatus, setBiliStatus] = useState<BiliLoginStatus | null>(null);
  const [biliLoading, setBiliLoading] = useState(true);
  const [showQr, setShowQr] = useState(false);
  const [biliMsg, setBiliMsg] = useState('');
  const [biliErr, setBiliErr] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const loadBiliStatus = useCallback(async () => {
    try {
      setBiliStatus(await bilibiliApi.loginStatus());
    } catch {
      setBiliStatus({ loggedIn: false, hasRefreshToken: false });
    } finally {
      setBiliLoading(false);
    }
  }, []);

  useEffect(() => {
    api<SettingsPayload>('/settings')
      .then((r) => {
        setS(r);
        setBaseUrl(r.llm.baseUrl);
        setModel(r.llm.model);
        setTargetLang(r.translate.targetLang);
      })
      .catch((e) => setError((e as Error).message));
    void loadBiliStatus();
  }, [loadBiliStatus]);

  const save = async () => {
    setMsg('');
    setError('');
    try {
      await api('/settings', {
        method: 'PUT',
        body: { llm: { baseUrl, model, apiKey }, translate: { targetLang } },
      });
      setApiKey('');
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

  /** 手动保存 Cookie（备用方式，服务端忽略空值） */
  const saveCookie = async () => {
    setBiliMsg('');
    setBiliErr('');
    if (!cookie.trim()) {
      setBiliErr('请先粘贴 Cookie 内容');
      return;
    }
    try {
      await api('/settings', { method: 'PUT', body: { bilibili: { cookie } } });
      setCookie('');
      setBiliMsg('Cookie 已保存');
      setS(await api<SettingsPayload>('/settings'));
      await loadBiliStatus();
    } catch (e) {
      setBiliErr((e as Error).message);
    }
  };

  /** 手动续期登录凭证 */
  const refreshCookie = async () => {
    setRefreshing(true);
    setBiliMsg('');
    setBiliErr('');
    try {
      const r = await bilibiliApi.refreshCookie();
      setBiliMsg(`登录凭证已刷新${r.cookieUpdatedAt ? `（${fmtTime(r.cookieUpdatedAt)}）` : ''}`);
      await loadBiliStatus();
    } catch (e) {
      setBiliErr((e as Error).message);
    } finally {
      setRefreshing(false);
    }
  };

  /** 扫码登录成功：刷新状态，并提示可重新导入视频获取逐字稿 */
  const onQrSuccess = async () => {
    setShowQr(false);
    setBiliErr('');
    setBiliMsg('登录成功！现在可以重新导入 B 站视频以获取 AI 字幕逐字稿。');
    await loadBiliStatus();
    api<SettingsPayload>('/settings').then(setS).catch(() => undefined);
  };

  if (!s) return <div className="loading">加载中…</div>;

  return (
    <div>
      <h1 className="page-title">设置</h1>

      {/* ── B 站账号 ── */}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ margin: '0 0 12px' }}>B 站账号</h3>
        <div className="bili-login-row">
          <span className={`bili-dot ${biliLoading ? 'loading' : biliStatus?.loggedIn ? 'on' : 'off'}`} />
          <span className="bili-login-text">
            {biliLoading
              ? '登录状态检测中…'
              : biliStatus?.loggedIn
                ? <>已登录{biliStatus.userName ? <>：<strong>{biliStatus.userName}</strong></> : null}</>
                : '未登录（导入 B 站视频时可能无法获取 AI 字幕）'}
          </span>
          {!biliLoading && biliStatus?.loggedIn && biliStatus.cookieUpdatedAt && (
            <span className="muted" style={{ fontSize: 12 }}>凭证更新于 {fmtTime(biliStatus.cookieUpdatedAt)}</span>
          )}
        </div>
        {biliErr && <div className="error" style={{ margin: '8px 0' }}>{biliErr}</div>}
        {biliMsg && <div className="bili-ok-msg">{biliMsg}</div>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
          <button className="btn btn-primary" onClick={() => setShowQr(true)}>
            {biliStatus?.loggedIn ? '扫码登录（切换账号）' : '扫码登录'}
          </button>
          {(biliStatus?.loggedIn || biliStatus?.hasRefreshToken) && (
            <button className="btn" onClick={refreshCookie} disabled={refreshing}>
              {refreshing ? '续期中…' : biliStatus?.loggedIn ? '刷新登录凭证' : '尝试刷新凭证'}
            </button>
          )}
        </div>
        <details className="bili-manual">
          <summary>手动粘贴 Cookie（备用方式）</summary>
          <div className="form-row" style={{ marginBottom: 0 }}>
            <label>
              B 站 Cookie（获取 AI 字幕用）{s.bilibili.cookieFromEnv
                ? <span style={{ color: 'var(--ok)' }}>（已通过环境变量配置）</span>
                : s.bilibili.cookieSet && <span style={{ color: 'var(--ok)' }}>（已设置）</span>}
            </label>
            <input type="password" value={cookie} onChange={(e) => setCookie(e.target.value)} placeholder="SESSDATA=…; bili_jct=…" autoComplete="off" />
          </div>
          <button className="btn btn-sm" style={{ marginTop: 8 }} onClick={saveCookie}>保存 Cookie</button>
        </details>
      </div>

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
          <li>B 站登录推荐扫码，凭证自动保存并支持续期；手动粘贴 Cookie 作为备用。</li>
          <li>音标发音优先用预生成静态音频（运行 scripts/generate-ipa-audio.mjs 生成），否则朗读示例词。</li>
          <li>未配置 LLM Key 时，翻译 / 对话 / Overview 不可用；音标与文章阅读仍可用。</li>
        </ul>
      </div>

      {showQr && <BilibiliQrModal onClose={() => setShowQr(false)} onSuccess={() => void onQrSuccess()} />}
    </div>
  );
}
