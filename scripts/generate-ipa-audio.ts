/**
 * 预生成音标静态音频到 static/audio/ipa/*.mp3
 *
 * 两种模式（自动选择）：
 *  1. 若设置了 AZURE_SPEECH_KEY + AZURE_SPEECH_REGION，用 Azure SSML <phoneme alphabet="ipa"> 合成孤立音标音（首选，音质最好）。
 *  2. 否则用 Google 翻译 TTS（免 key，非官方）朗读示例词作为兜底。
 *
 * 用法：
 *   AZURE_SPEECH_KEY=xxx AZURE_SPEECH_REGION=eastus pnpm generate:ipa
 *   # 或直接：pnpm generate:ipa  （走示例词兜底）
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { IPA_SYMBOLS } from '../src/server/data/ipa.js';

const OUT = path.join(process.cwd(), 'static', 'audio', 'ipa');
const AZURE_KEY = process.env.AZURE_SPEECH_KEY;
const AZURE_REGION = process.env.AZURE_SPEECH_REGION;
const VOICE = process.env.AZURE_VOICE || 'en-US-JennyNeural';

function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function azureToken(): Promise<string> {
  const url = `https://${AZURE_REGION}.api.cognitive.microsoft.com/sts/v1.0/issueToken`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Ocp-Apim-Subscription-Key': AZURE_KEY as string, 'Content-Length': '0' },
  });
  if (!res.ok) throw new Error(`获取 Azure token 失败 (${res.status})`);
  return res.text();
}

async function azureTts(ssml: string, token: string): Promise<Buffer> {
  const url = `https://${AZURE_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      'User-Agent': 'subway-english',
    },
    body: ssml,
  });
  if (!res.ok) throw new Error(`Azure TTS 失败 (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

async function googleTts(word: string): Promise<Buffer> {
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en&q=${encodeURIComponent(word)}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Google TTS 失败 (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  let token: string | null = null;
  if (AZURE_KEY && AZURE_REGION) {
    process.stdout.write('使用 Azure SSML 音素合成…\n');
    token = await azureToken();
  } else {
    process.stdout.write('未配置 Azure，使用示例词朗读兜底（Google TTS）…\n');
  }

  let ok = 0;
  let failed = 0;
  for (const s of IPA_SYMBOLS) {
    const file = path.join(OUT, `${s.id}.mp3`);
    try {
      let buf: Buffer;
      if (token) {
        const ssml =
          `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">` +
          `<voice name="${VOICE}"><phoneme alphabet="ipa" ph="${xmlEscape(s.symbol)}">${xmlEscape(s.example)}</phoneme></voice>` +
          `</speak>`;
        buf = await azureTts(ssml, token);
      } else {
        buf = await googleTts(s.example);
      }
      if (buf.length === 0) throw new Error('音频为空');
      writeFileSync(file, buf);
      ok++;
      process.stdout.write(`✓ ${s.id} (/${s.symbol}/)\n`);
    } catch (e) {
      failed++;
      process.stdout.write(`✗ ${s.id}: ${(e as Error).message}\n`);
    }
  }
  process.stdout.write(`\n完成：成功 ${ok}，失败 ${failed}。输出目录：${OUT}\n`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
