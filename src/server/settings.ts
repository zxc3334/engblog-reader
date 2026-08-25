import { getDb } from './db.js';
import { encryptSecret, decryptSecret } from './crypto.js';

export function getSecret(): string {
  return process.env.SECRET || 'dev-secret-change-me';
}

/** 需要加密存储的敏感键 */
const SENSITIVE_KEYS = new Set(['llm.apiKey', 'tts.apiKey', 'asr.apiKey', 'bilibili.cookie']);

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

export function getLlmConfig(): LlmConfig | null {
  const envKey = process.env.DEEPSEEK_API_KEY?.trim();
  const apiKey = envKey || getSetting('llm.apiKey');
  if (!apiKey) return null;
  return {
    baseUrl: getSetting('llm.baseUrl') || 'https://api.deepseek.com/v1',
    apiKey,
    model: getSetting('llm.model') || 'deepseek-chat',
    targetLang: getSetting('translate.targetLang') || '中文',
  };
}

export function getBilibiliCookie(): string | undefined {
  return process.env.BILIBILI_COOKIE?.trim() || getSetting('bilibili.cookie') || undefined;
}

/** 返回给前端的配置快照（敏感值不回显，只给"是否已设置"标记） */
export function getSettingsPayload() {
  const envApiKey = Boolean(process.env.DEEPSEEK_API_KEY?.trim());
  const envCookie = Boolean(process.env.BILIBILI_COOKIE?.trim());
  return {
    llm: {
      baseUrl: getSetting('llm.baseUrl') || 'https://api.deepseek.com/v1',
      model: getSetting('llm.model') || 'deepseek-chat',
      apiKeySet: envApiKey || Boolean(getSetting('llm.apiKey')),
      apiKeyFromEnv: envApiKey,
    },
    translate: {
      targetLang: getSetting('translate.targetLang') || '中文',
    },
    tts: {
      provider: getSetting('tts.provider') || 'web-speech',
      apiKeySet: Boolean(getSetting('tts.apiKey')),
    },
    bilibili: {
      cookieSet: envCookie || Boolean(getSetting('bilibili.cookie')),
      cookieFromEnv: envCookie,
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
