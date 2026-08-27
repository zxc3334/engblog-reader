import { createHash, publicEncrypt, constants } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29,
  28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25,
  54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
];

function mixinKey(orig: string): string {
  return MIXIN_KEY_ENC_TAB.map((n) => orig[n]).join('').slice(0, 32);
}

let wbiKeys: { img: string; sub: string } | null = null;

async function getWbiKeys(cookie?: string): Promise<{ img: string; sub: string }> {
  if (wbiKeys) return wbiKeys;
  const headers: Record<string, string> = { 'User-Agent': UA };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch('https://api.bilibili.com/x/web-interface/nav', { headers });
  const data = (await res.json()) as any;
  const imgUrl: string = data?.data?.wbi_img?.img_url || '';
  const subUrl: string = data?.data?.wbi_img?.sub_url || '';
  const img = imgUrl.split('/').pop()?.split('.')[0] || '';
  const sub = subUrl.split('/').pop()?.split('.')[0] || '';
  wbiKeys = { img, sub };
  return wbiKeys;
}

function signWbi(params: Record<string, string | number>, imgKey: string, subKey: string) {
  const mixin = mixinKey(imgKey + subKey);
  const wts = Math.round(Date.now() / 1000);
  const all: Record<string, string> = { wts: String(wts) };
  for (const [k, v] of Object.entries(params)) all[k] = String(v);
  const query = Object.keys(all)
    .sort()
    .map((k) => {
      const v = all[k].replace(/[!'()*]/g, '');
      return `${encodeURIComponent(k)}=${encodeURIComponent(v)}`;
    })
    .join('&');
  const wRid = createHash('md5').update(query + mixin).digest('hex');
  return { w_rid: wRid, wts: String(wts) };
}

export function extractBvid(input: string): string | null {
  const m = input.trim().match(/BV[0-9A-Za-z]{10}/);
  return m ? m[0] : null;
}

export async function resolveBvid(input: string): Promise<string> {
  const direct = extractBvid(input);
  if (direct) return direct;
  if (/b23\.tv|bili2233\.cn/i.test(input)) {
    const res = await fetch(input, { redirect: 'follow', headers: { 'User-Agent': UA } });
    const final = extractBvid(res.url || input);
    if (final) return final;
  }
  throw new Error('无法识别 B 站链接或 BV 号');
}

export interface VideoMeta {
  bvid: string;
  title: string;
  cover: string;
  uploader: string;
  duration: number;
  cid: number;
  page: number;
  description: string;
}

export async function getVideoMeta(bvid: string): Promise<VideoMeta> {
  const url = `https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  const data = (await res.json()) as any;
  if (data?.code !== 0) throw new Error(`获取视频信息失败: ${data?.message || data?.code}`);
  const d = data.data;
  return {
    bvid: d.bvid,
    title: d.title || '',
    cover: d.pic || '',
    uploader: d.owner?.name || '',
    duration: d.duration || 0,
    cid: d.cid || 0,
    page: d.videos || 1,
    description: d.desc || '',
  };
}

/** 登录态检查的三态结果：区分「真实未登录」与「网络错误导致的无法验证」 */
export type LoginCheckResult = 'loggedIn' | 'loggedOut' | 'networkError';

/** 检查给定 Cookie 是否仍处于登录态（AI 字幕接口要求登录） */
export async function checkLogin(cookie: string): Promise<LoginCheckResult> {
  try {
    const res = await fetch('https://api.bilibili.com/x/web-interface/nav', {
      headers: { 'User-Agent': UA, Cookie: cookie },
    });
    const data = (await res.json()) as any;
    return data?.data?.isLogin === true ? 'loggedIn' : 'loggedOut';
  } catch {
    return 'networkError';
  }
}

export interface SubtitleInfo {
  lan: string;
  lanDoc: string;
  url: string;
}

export interface ChapterPoint {
  content: string;
  from: number;
  to: number;
}

export async function getPlayerData(
  bvid: string,
  cid: number,
  cookie?: string,
): Promise<{ subtitles: SubtitleInfo[]; chapters: ChapterPoint[] }> {
  const keys = await getWbiKeys(cookie);
  const { w_rid, wts } = signWbi({ bvid, cid }, keys.img, keys.sub);
  const url = `https://api.bilibili.com/x/player/wbi/v2?bvid=${bvid}&cid=${cid}&w_rid=${w_rid}&wts=${wts}`;
  const headers: Record<string, string> = { 'User-Agent': UA, Referer: 'https://www.bilibili.com/' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(url, { headers });
  const data = (await res.json()) as any;
  if (data?.code !== 0) throw new Error(`获取播放器信息失败: ${data?.message || data?.code}`);
  const d = data.data || {};
  const subtitles: SubtitleInfo[] = (d.subtitle?.subtitles || []).map((s: any) => ({
    lan: s.lan,
    lanDoc: s.lan_doc,
    url: s.subtitle_url,
  }));
  const chapters: ChapterPoint[] = (d.view_points || []).map((v: any) => ({
    content: v.content,
    from: v.from,
    to: v.to,
  }));
  return { subtitles, chapters };
}

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export async function getTranscriptFromUrl(subtitleUrl: string): Promise<TranscriptSegment[]> {
  const url = subtitleUrl.startsWith('//') ? 'https:' + subtitleUrl : subtitleUrl;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  const data = (await res.json()) as any;
  const body: { from?: number; to?: number; content?: string }[] = data?.body || [];
  return body
    .map((b) => ({ start: Number(b.from), end: Number(b.to), text: String(b.content || '').trim() }))
    .filter((s) => s.text);
}

export async function getAudioStreamUrl(
  bvid: string,
  cid: number,
  cookie?: string,
): Promise<{ url: string; duration: number }> {
  const keys = await getWbiKeys(cookie);
  const { w_rid, wts } = signWbi({ bvid, cid, fnval: 16, fnver: 0, fourk: 1 }, keys.img, keys.sub);
  const url = `https://api.bilibili.com/x/player/playurl?bvid=${bvid}&cid=${cid}&fnval=16&fnver=0&fourk=1&w_rid=${w_rid}&wts=${wts}`;
  const headers: Record<string, string> = {
    'User-Agent': UA,
    Referer: 'https://www.bilibili.com/',
  };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(url, { headers });
  const data = (await res.json()) as any;
  if (data?.code !== 0) throw new Error(`获取音频流失败: ${data?.message || data?.code}`);
  const audioUrl: string = data?.data?.dash?.audio?.[0]?.baseUrl;
  if (!audioUrl) throw new Error('未找到 DASH 音频流');
  const duration = Math.round((data?.data?.timelength || 0) / 1000);
  return { url: audioUrl, duration };
}

export async function downloadAudio(audioUrl: string, savePath: string): Promise<void> {
  const dir = path.dirname(savePath);
  mkdirSync(dir, { recursive: true });
  const res = await fetch(audioUrl, {
    headers: {
      'User-Agent': UA,
      Referer: 'https://www.bilibili.com/',
    },
  });
  if (!res.ok || !res.body) throw new Error(`下载音频失败: HTTP ${res.status}`);
  const reader = res.body.getReader();
  const ws = createWriteStream(savePath);
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      ws.write(value);
    }
  } finally {
    ws.end();
  }
}

// ─────────────────────────────────────────────────────────────
// 扫码登录 & Cookie 自动续期（B 站官方 passport API）
// ─────────────────────────────────────────────────────────────

/** 从 fetch 响应的 Set-Cookie 头中提取指定 cookie 字段（依赖 Node 22 的 headers.getSetCookie()） */
function extractSetCookieValues(res: Response, names: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  const setCookies: string[] =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : // 回退：headers.get() 返回 string | null，包装成单元素数组；
        // 注意该回退在多 Set-Cookie 合并时可能不可靠，实际依赖 Node 22 的 getSetCookie()
        (() => {
          const v = res.headers.get('set-cookie');
          return v ? [v] : [];
        })();
  for (const sc of setCookies) {
    const first = sc.split(';')[0] || '';
    const idx = first.indexOf('=');
    if (idx <= 0) continue;
    const name = first.slice(0, idx).trim();
    if (names.includes(name)) out[name] = first.slice(idx + 1).trim();
  }
  return out;
}

/** 把 cookie 字符串解析为 map */
function parseCookieString(cookie: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of cookie.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return out;
}

/** 把新字段合并进已有 cookie 字符串（保留 buvid3 等设备指纹字段） */
function mergeCookie(existing: string | undefined, updates: Record<string, string>): string {
  const map = existing ? parseCookieString(existing) : {};
  for (const [k, v] of Object.entries(updates)) {
    if (v) map[k] = v;
  }
  return Object.entries(map)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

export interface QrLoginTicket {
  qrcodeUrl: string;
  qrcodeKey: string;
}

/** 生成扫码登录二维码 */
export async function generateQrLogin(): Promise<QrLoginTicket> {
  const res = await fetch('https://passport.bilibili.com/x/passport-login/web/qrcode/generate', {
    headers: { 'User-Agent': UA },
  });
  const data = (await res.json()) as any;
  if (data?.code !== 0 || !data?.data?.qrcode_key) {
    throw new Error(`生成二维码失败: ${data?.message || data?.code}`);
  }
  return { qrcodeUrl: data.data.url, qrcodeKey: data.data.qrcode_key };
}

export type QrLoginStatus = 'waiting' | 'scanned' | 'expired' | 'success' | 'unknown';

export interface QrPollResult {
  status: QrLoginStatus;
  code: number;
  message: string;
  /** 仅 status === 'success' 时存在 */
  cookie?: string;
  refreshToken?: string;
}

/** 轮询扫码状态；登录成功时从 Set-Cookie 提取凭证并拼出完整 cookie 字符串 */
export async function pollQrLogin(qrcodeKey: string): Promise<QrPollResult> {
  const url = `https://passport.bilibili.com/x/passport-login/web/qrcode/poll?qrcode_key=${encodeURIComponent(qrcodeKey)}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  const data = (await res.json()) as any;
  const code: number = data?.data?.code ?? -1;
  const message: string = data?.data?.message || '';

  if (code === 0) {
    const vals = extractSetCookieValues(res, ['SESSDATA', 'bili_jct', 'DedeUserID']);
    if (!vals.SESSDATA || !vals.bili_jct || !vals.DedeUserID) {
      throw new Error('登录成功但未从 Set-Cookie 中提取到完整凭证');
    }
    const refreshToken: string = data?.data?.refresh_token || '';
    return {
      status: 'success',
      code,
      message,
      cookie: `SESSDATA=${vals.SESSDATA}; bili_jct=${vals.bili_jct}; DedeUserID=${vals.DedeUserID}`,
      refreshToken,
    };
  }
  if (code === 86101) return { status: 'waiting', code, message };
  if (code === 86090) return { status: 'scanned', code, message };
  if (code === 86038) return { status: 'expired', code, message };
  return { status: 'unknown', code, message };
}

export interface NavInfo {
  loggedIn: boolean;
  userName?: string;
}

/** 通过 nav 接口检测登录态并取用户名 */
export async function getNavInfo(cookie: string): Promise<NavInfo> {
  const res = await fetch('https://api.bilibili.com/x/web-interface/nav', {
    headers: { 'User-Agent': UA, Cookie: cookie },
  });
  const data = (await res.json()) as any;
  if (data?.data?.isLogin === true) {
    return { loggedIn: true, userName: data.data.uname || undefined };
  }
  return { loggedIn: false };
}

export interface RefreshCookieResult {
  cookie: string;
  refreshToken: string;
}

/** B 站官方 CorrespondPath 公钥（PEM，RSA-OAEP/SHA-256） */
const CORRESPOND_PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDLgd2OAkcGVtoE3ThUREbio0Eg
Uc/prcajMKXvkCKFCWhJYJcLkcM2DKKcSeFpD/j6Boy538YXnR6VhcuUJOhH2x71
nzPjfdTcqMz7djHum0qSZA0AyCBDABUqCrfNgCiJ00Ra7GmRj+YCK1NJEuewlb40
JNrRuoEUXpabUzGB8QIDAQAB
-----END PUBLIC KEY-----`;

/** 生成 CorrespondPath：RSA-OAEP 加密 `refresh_${timestamp}` 后转小写 hex */
function getCorrespondPath(timestamp: number): string {
  const encrypted = publicEncrypt(
    {
      key: CORRESPOND_PUBLIC_KEY_PEM,
      padding: constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    Buffer.from(`refresh_${timestamp}`),
  );
  return encrypted.toString('hex');
}

/** 通过 correspond 页面获取 refresh_csrf 实时刷新口令 */
async function getRefreshCsrf(cookie: string, timestamp: number): Promise<string> {
  const path = getCorrespondPath(timestamp);
  const res = await fetch(`https://www.bilibili.com/correspond/1/${path}`, {
    headers: { 'User-Agent': UA, Cookie: cookie, Referer: 'https://www.bilibili.com/' },
  });
  const html = await res.text();
  const m = html.match(/<div\s+id="1-name"[^>]*>([^<]+)</i);
  const csrf = m?.[1]?.trim();
  if (!csrf) throw new Error('获取 refresh_csrf 失败（correspond 页面未返回口令）');
  return csrf;
}

/** 查询当前 Cookie 是否到了需要刷新的时机（官方 /web/cookie/info） */
export async function checkCookieNeedRefresh(cookie: string): Promise<boolean> {
  const jct = parseCookieString(cookie).bili_jct || '';
  const res = await fetch(
    `https://passport.bilibili.com/x/passport-login/web/cookie/info?csrf=${encodeURIComponent(jct)}`,
    { headers: { 'User-Agent': UA, Cookie: cookie } },
  );
  const data = (await res.json()) as any;
  if (data?.code !== 0) throw new Error(`Cookie 状态检查失败: ${data?.message || data?.code}`);
  return data?.data?.refresh === true;
}

/**
 * 基于 B 站官方 Cookie 刷新机制续期（完整流程）：
 * 1. GET /web/cookie/info 获取 timestamp（接口异常时回退用当前时间）
 * 2. RSA-OAEP 生成 CorrespondPath → GET bilibili.com/correspond/1/{path} 取 refresh_csrf
 * 3. POST /web/cookie/refresh（csrf + refresh_csrf + refresh_token）→ 从 Set-Cookie 取新 SESSDATA/bili_jct
 * 4. POST /web/cookie/confirm 用新 Cookie 失效旧 refresh_token（失败不阻断）
 * 前提：refresh_token 未失效（每次续期会轮换，断链后需重新扫码登录）。
 * 注意：info 返回 refresh=false 不作为跳过依据——该标记与登录态不完全同步，
 * 由调用方（调度器/手动接口）决定是否执行。
 */
export async function refreshBilibiliCookie(
  cookie: string,
  refreshToken: string,
): Promise<RefreshCookieResult> {
  const jct = parseCookieString(cookie).bili_jct;
  if (!jct) throw new Error('当前 Cookie 缺少 bili_jct，无法续期');
  if (!refreshToken) throw new Error('缺少 refresh_token，无法续期（需先扫码登录获取）');

  // 1. 取官方 timestamp（异常时回退当前时间，不阻断流程）
  let timestamp = Date.now();
  try {
    const infoUrl = `https://passport.bilibili.com/x/passport-login/web/cookie/info?csrf=${encodeURIComponent(jct)}`;
    const infoRes = await fetch(infoUrl, { headers: { 'User-Agent': UA, Cookie: cookie } });
    const info = (await infoRes.json()) as any;
    if (info?.code === 0) {
      timestamp = Number(info?.data?.timestamp) || Date.now();
    }
  } catch {
    /* info 异常时用当前时间戳继续 */
  }

  // 2. 获取 refresh_csrf
  const refreshCsrf = await getRefreshCsrf(cookie, timestamp);

  // 3. 执行刷新（POST，GET 会 405）
  const res = await fetch('https://passport.bilibili.com/x/passport-login/web/cookie/refresh', {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      Cookie: cookie,
      Referer: 'https://www.bilibili.com/',
      Origin: 'https://www.bilibili.com',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body:
      `csrf=${encodeURIComponent(jct)}` +
      `&refresh_csrf=${encodeURIComponent(refreshCsrf)}` +
      `&refresh_token=${encodeURIComponent(refreshToken)}` +
      `&source=main_web`,
  });
  const data = (await res.json()) as any;
  if (data?.code !== 0) {
    throw new Error(`Cookie 续期失败: ${data?.message || data?.code}`);
  }

  const vals = extractSetCookieValues(res, ['SESSDATA', 'bili_jct']);
  const newRefreshToken: string = data?.data?.refresh_token || '';
  if (!vals.SESSDATA || !vals.bili_jct || !newRefreshToken) {
    throw new Error('续期响应缺少新凭证（SESSDATA/bili_jct/refresh_token）');
  }

  const merged = mergeCookie(cookie, {
    SESSDATA: vals.SESSDATA,
    bili_jct: vals.bili_jct,
  });

  // 4. 确认更新：用新 Cookie + 旧 refresh_token 失效旧令牌（失败不阻断）
  try {
    await fetch('https://passport.bilibili.com/x/passport-login/web/cookie/confirm', {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        Cookie: merged,
        Referer: 'https://www.bilibili.com/',
        Origin: 'https://www.bilibili.com',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: `csrf=${encodeURIComponent(vals.bili_jct)}&refresh_token=${encodeURIComponent(refreshToken)}`,
    });
  } catch {
    /* 旧 token 失效失败不阻断续期 */
  }

  return { cookie: merged, refreshToken: newRefreshToken };
}

/** 每 25 天自动续期一次的阈值（毫秒） */
const COOKIE_MAX_AGE_MS = 25 * 24 * 60 * 60 * 1000;
/** 自动检查间隔：1 小时 */
const COOKIE_CHECK_INTERVAL_MS = 60 * 60 * 1000;
/** 避免缺少 refresh_token 的警告每小时刷屏（每进程只提醒一次） */
let warnedMissingRefreshToken = false;

/**
 * 自动续期调度：每小时检查一次。
 * 触发条件：距上次更新超过 25 天，或 nav 返回未登录。
 * 失败仅打 warn 日志，不影响服务运行。
 */
export function startCookieAutoRefresh(deps: {
  getCookie: () => string | undefined;
  getRefreshToken: () => string | undefined;
  getUpdatedAt: () => string | undefined;
  persist: (cookie: string, refreshToken: string, updatedAt: string) => void;
  log: { info: (...args: any[]) => void; warn: (...args: any[]) => void };
}): NodeJS.Timeout {
  const check = async () => {
    try {
      const cookie = deps.getCookie();
      if (!cookie) return;
      const updatedAt = deps.getUpdatedAt();
      const age = updatedAt ? Date.now() - Date.parse(updatedAt) : Infinity;
      const stale = age > COOKIE_MAX_AGE_MS;
      let needRefresh = stale;
      if (!needRefresh) {
        const nav = await getNavInfo(cookie);
        if (!nav.loggedIn) {
          needRefresh = true;
        } else {
          // 登录态正常时再看官方是否标记需要刷新（info 异常则忽略）
          try {
            needRefresh = await checkCookieNeedRefresh(cookie);
          } catch {
            needRefresh = false;
          }
        }
      }
      if (!needRefresh) return;

      const refreshToken = deps.getRefreshToken();
      if (!refreshToken) {
        if (!warnedMissingRefreshToken) {
          warnedMissingRefreshToken = true;
          deps.log.warn(
            'bilibili cookie 需要续期但缺少 refresh_token（手动复制的 Cookie 无法自动续期，请扫码登录）',
          );
        }
        return;
      }
      const result = await refreshBilibiliCookie(cookie, refreshToken);
      deps.persist(result.cookie, result.refreshToken, new Date().toISOString());
      deps.log.info('bilibili cookie 自动续期成功');
    } catch (e) {
      deps.log.warn(`bilibili cookie 自动续期失败: ${(e as Error).message}`);
    }
  };

  // 启动后先检查一次，之后每小时检查；不阻塞进程退出（仅对非主流程计时器）
  void check();
  const timer = setInterval(() => void check(), COOKIE_CHECK_INTERVAL_MS);
  timer.unref?.();
  return timer;
}
