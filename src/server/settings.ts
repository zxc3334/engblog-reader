import { getDb } from './db.js';
import { encryptSecret, decryptSecret } from './crypto.js';

export function getSecret(): string {
  return process.env.SECRET || 'dev-secret-change-me';
}

/** 需要加密存储的敏感键 */
const SENSITIVE_KEYS = new Set([
  'llm.apiKey',
  'tts.apiKey',
  'asr.apiKey',
  'bilibili.cookie',
  'bilibili.refresh_token',
]);

export function getSetting(key: string): string | undefined {
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  if (!row) return undefined;
  if (SENSITIVE_KEYS.has(key)) {
    try {
      return decryptSecret(row.value, getSecret());
    } catch {
      return undefined;
    }
  }
  return row.value;
}

export function setSetting(key: string, value: string): void {
  const stored = SENSITIVE_KEYS.has(key) ? encryptSecret(value, getSecret()) : value;
  getDb()
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, stored);
}

export function deleteSetting(key: string): void {
  getDb().prepare('DELETE FROM settings WHERE key = ?').run(key);
}

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  targetLang: string;
}

/** 双凭证来源并存时，每进程只提醒一次（避免维护者被 .env 里的旧值误导） */
let warnedLlmDualSource = false;
let warnedCookieDualSource = false;

export function getLlmConfig(): LlmConfig | null {
  const envKey = process.env.DEEPSEEK_API_KEY?.trim();
  const dbKey = getSetting('llm.apiKey');
  // 用户在「设置」页显式保存的 key 优先：环境变量可能是历史遗留，
  // 与数据库里的 llm.baseUrl / llm.model 不属于同一平台，会导致鉴权 401
  if (dbKey && envKey && !warnedLlmDualSource) {
    warnedLlmDualSource = true;
    console.warn(
      '[settings] 数据库与 .env 同时存在 LLM API Key，实际生效的是设置页保存的数据库值（.env 中的 DEEPSEEK_API_KEY 被忽略）',
    );
  }
  const apiKey = dbKey || envKey;
  if (!apiKey) return null;
  return {
    baseUrl: getSetting('llm.baseUrl') || 'https://api.deepseek.com/v1',
    apiKey,
    model: getSetting('llm.model') || 'deepseek-chat',
    targetLang: getSetting('translate.targetLang') || '中文',
  };
}

export function getBilibiliCookie(): string | undefined {
  // 扫码登录写入数据库的 Cookie 优先；.env 仅作回退（历史遗留配置）
  const dbCookie = getSetting('bilibili.cookie');
  const envCookie = process.env.BILIBILI_COOKIE?.trim();
  if (dbCookie && envCookie && !warnedCookieDualSource) {
    warnedCookieDualSource = true;
    console.warn(
      '[settings] 数据库与 .env 同时存在 B 站 Cookie，实际生效的是扫码登录写入的数据库值（.env 中的 BILIBILI_COOKIE 被忽略）',
    );
  }
  return dbCookie || envCookie || undefined;
}

export function getBilibiliRefreshToken(): string | undefined {
  return getSetting('bilibili.refresh_token') || undefined;
}

/** 返回给前端的配置快照（敏感值不回显，只给"是否已设置"标记） */
export function getSettingsPayload() {
  const envApiKey = Boolean(process.env.DEEPSEEK_API_KEY?.trim());
  const dbApiKey = Boolean(getSetting('llm.apiKey'));
  const envCookie = Boolean(process.env.BILIBILI_COOKIE?.trim());
  const dbCookie = Boolean(getSetting('bilibili.cookie'));
  return {
    llm: {
      baseUrl: getSetting('llm.baseUrl') || 'https://api.deepseek.com/v1',
      model: getSetting('llm.model') || 'deepseek-chat',
      apiKeySet: envApiKey || dbApiKey,
      apiKeyFromEnv: envApiKey && !dbApiKey,
    },
    translate: {
      targetLang: getSetting('translate.targetLang') || '中文',
    },
    tts: {
      provider: getSetting('tts.provider') || 'web-speech',
      apiKeySet: Boolean(getSetting('tts.apiKey')),
    },
    bilibili: {
      cookieSet: envCookie || dbCookie,
      cookieFromEnv: envCookie && !dbCookie,
      cookieUpdatedAt: getSetting('bilibili.cookie_updated_at') || null,
    },
  };
}

interface SettingsPayload {
  llm?: { baseUrl?: string; model?: string; apiKey?: string };
  translate?: { targetLang?: string };
  tts?: { provider?: string; apiKey?: string };
  bilibili?: { cookie?: string };
}

export function applySettings(payload: SettingsPayload): void {
  if (payload.llm) {
    if (typeof payload.llm.baseUrl === 'string' && payload.llm.baseUrl.trim()) {
      setSetting('llm.baseUrl', payload.llm.baseUrl.trim());
    }
    if (typeof payload.llm.model === 'string' && payload.llm.model.trim()) {
      setSetting('llm.model', payload.llm.model.trim());
    }
    if (typeof payload.llm.apiKey === 'string' && payload.llm.apiKey.trim()) {
      setSetting('llm.apiKey', payload.llm.apiKey.trim());
    }
  }
  if (payload.translate && typeof payload.translate.targetLang === 'string') {
    setSetting('translate.targetLang', payload.translate.targetLang.trim() || '中文');
  }
  if (payload.tts) {
    if (typeof payload.tts.provider === 'string') setSetting('tts.provider', payload.tts.provider);
    if (typeof payload.tts.apiKey === 'string' && payload.tts.apiKey.trim()) {
      setSetting('tts.apiKey', payload.tts.apiKey.trim());
    }
  }
  if (payload.bilibili && typeof payload.bilibili.cookie === 'string' && payload.bilibili.cookie.trim()) {
    setSetting('bilibili.cookie', payload.bilibili.cookie.trim());
  }
}
