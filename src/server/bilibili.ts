import { createHash } from 'node:crypto';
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
