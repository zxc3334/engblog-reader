export async function api<T = unknown>(
  path: string,
  opts?: { method?: string; body?: unknown },
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: opts?.method || 'GET',
    headers: opts?.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as any)?.error || `请求失败 (${res.status})`);
  }
  return data as T;
}

// ── B 站扫码登录 ─────────────────────────────────────────
export interface BiliQrTicket {
  qrcodeUrl: string;
  qrcodeKey: string;
}

export type BiliQrStatusName = 'waiting' | 'scanned' | 'expired' | 'success' | 'unknown';

export interface BiliQrStatus {
  status: BiliQrStatusName;
  code: number;
  message: string;
  loggedIn: boolean;
}

export interface BiliLoginStatus {
  loggedIn: boolean;
  userName?: string;
  cookieUpdatedAt?: string;
  hasRefreshToken: boolean;
}

export const bilibiliApi = {
  /** 申请扫码登录二维码 */
  qrLogin: () => api<BiliQrTicket>('/bilibili/qr-login', { method: 'POST', body: {} }),
  /** 查询扫码状态（前端每 2 秒轮询一次） */
  qrStatus: (qrcodeKey: string) =>
    api<BiliQrStatus>(`/bilibili/qr-status?qrcodeKey=${encodeURIComponent(qrcodeKey)}`),
  /** 当前登录状态 */
  loginStatus: () => api<BiliLoginStatus>('/bilibili/login-status'),
  /** 手动续期 Cookie */
  refreshCookie: () =>
    api<{ ok: boolean; cookieUpdatedAt?: string }>('/bilibili/refresh-cookie', { method: 'POST', body: {} }),
};
