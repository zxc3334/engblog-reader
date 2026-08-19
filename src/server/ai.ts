import { ProxyAgent } from 'undici';
import { getLlmConfig } from './settings.js';

/** Node 内置 fetch 不读 HTTPS_PROXY 环境变量，需要显式挂 ProxyAgent（仅 LLM 请求走代理，国内服务不受影响） */
function proxyDispatcher(): ProxyAgent | undefined {
  const proxy =
    process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
  if (!proxy) return undefined;
  return new ProxyAgent(proxy);
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function endpoint(baseUrl: string): string {
  const b = baseUrl.replace(/\/+$/, '');
  if (b.endsWith('/chat/completions')) return b;
  if (b.endsWith('/v1')) return b + '/chat/completions';
  return b + '/v1/chat/completions';
}

async function chatCompletion(
  messages: ChatMessage[],
  opts: { temperature?: number; json?: boolean } = {},
): Promise<string> {
  const cfg = getLlmConfig();
  if (!cfg) throw new Error('未配置 LLM API Key，请到「设置」页填写');
  const url = endpoint(cfg.baseUrl);
  const body: Record<string, unknown> = {
    model: cfg.model,
    messages,
    temperature: opts.temperature ?? 0.3,
  };
  if (opts.json) body.response_format = { type: 'json_object' };

  const dispatcher = proxyDispatcher();
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000), // 避免上游卡死时请求永久挂起
    ...(dispatcher ? { dispatcher } : {}),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`LLM 请求失败 (${res.status}): ${text.slice(0, 300)}`);
  }
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data?.choices?.[0]?.message?.content ?? '';
  if (!content) throw new Error('LLM 返回为空');
  return content;
}

function extractJson(text: string): unknown {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {
    /* ignore */
  }
  const objStart = t.indexOf('{');
  const objEnd = t.lastIndexOf('}');
  const arrStart = t.indexOf('[');
  const arrEnd = t.lastIndexOf(']');
  if (objStart >= 0 && objEnd > objStart) {
    try {
      return JSON.parse(t.slice(objStart, objEnd + 1));
    } catch {
      /* ignore */
    }
  }
  if (arrStart >= 0 && arrEnd > arrStart) {
    try {
      return JSON.parse(t.slice(arrStart, arrEnd + 1));
    } catch {
      /* ignore */
    }
  }
  throw new Error('无法解析 LLM 返回的 JSON');
}

export async function translate(text: string, targetLang: string, context?: string): Promise<string> {
  const sys = `你是一名专业的翻译助手。请把用户提供的文本翻译成${targetLang}，只输出译文，不要解释、不要加引号、不要输出原文。`;
  const user = context ? `上下文：\n${context}\n\n需要翻译的文本：\n${text}` : `需要翻译的文本：\n${text}`;
  const out = await chatCompletion(
    [
      { role: 'system', content: sys },
      { role: 'user', content: user },
    ],
    { temperature: 0.2 },
  );
  return out.trim();
}

export async function translateSegments(
  segments: { id: number; text: string }[],
  targetLang: string,
): Promise<{ id: number; text: string }[]> {
  const out: { id: number; text: string }[] = [];
  const batchSize = 20;
  for (let i = 0; i < segments.length; i += batchSize) {
    const batch = segments.slice(i, i + batchSize);
    const sys = `你是专业翻译助手。把给定的句子列表逐条翻译成${targetLang}。严格输出 JSON 对象，格式为 {"items":[{"id":<数字>,"text":"<译文>"}]}，保持 id 与原文一一对应，只输出 JSON。`;
    const user = batch.map((s) => `[${s.id}] ${s.text}`).join('\n');
    const raw = await chatCompletion(
      [
        { role: 'system', content: sys },
        { role: 'user', content: user },
      ],
      { temperature: 0.2, json: true },
    );
    const parsed = extractJson(raw) as { items?: { id: number; text: string }[] } | null;
    for (const it of parsed?.items ?? []) {
      if (it && typeof it.id === 'number' && typeof it.text === 'string') {
        out.push({ id: it.id, text: it.text });
      }
    }
  }
  return out;
}

export interface WordExplain {
  meaning: string;
  pos: string;
  translation: string;
}

/** 结合整句上下文解释单词在语境中的含义（而不是孤立罗列词典义项） */
export async function explainWord(word: string, sentence: string): Promise<WordExplain> {
  const sys = `你是英语老师。用户给出一个英文单词和它所在的句子，请结合上下文解释这个单词在该句中的含义。严格输出 JSON：{"pos":"词性","meaning":"该语境下的中文释义，一两句、简明，若与常见义不同请点明","translation":"整句的中文翻译"}。只输出 JSON。`;
  const raw = await chatCompletion(
    [
      { role: 'system', content: sys },
      { role: 'user', content: `单词：${word}\n所在句子：${sentence}` },
    ],
    { temperature: 0.2, json: true },
  );
  const parsed = extractJson(raw) as Partial<WordExplain> | null;
  const meaning = String(parsed?.meaning ?? '').trim();
  if (!meaning) throw new Error('LLM 返回为空');
  return {
    meaning,
    pos: String(parsed?.pos ?? '').trim(),
    translation: String(parsed?.translation ?? '').trim(),
  };
}

export interface ChunkExplain {
  meaning: string;
  tag: 'Standup' | 'CodeReview' | 'Architecture' | 'Tradeoff' | 'Communication' | 'General';
  sweExample: string;
  sweExampleZh: string;
  collocations: string[];
  tips: string;
}

/** 面向外企程序员的词块（Chunk）深度解析：地道释义、场景分类、工作场景例句与搭配 */
export async function explainChunk(chunk: string, context?: string): Promise<ChunkExplain> {
  const sys = `你是硅谷资深架构师和外企英语教练。用户给出一个技术文章或开发交流中出现的英文技术词块（词组/固定搭配/句式），请结合上下文给出面向外企程序员的深度解析。
严格输出 JSON，格式如下：
{
  "meaning": "该词块简明地道中文释义（15字以内）",
  "tag": "最符合的场景标签，必须在 [Standup, CodeReview, Architecture, Tradeoff, Communication, General] 中选择其一",
  "sweExample": "一个真实的程序员工作场景英文例句（如站会汇报、PR Review、技术评审中母语者真实用法）",
  "sweExampleZh": "例句的中文翻译",
  "collocations": ["2-3个最常见的关联搭配词块"],
  "tips": "一句话外企使用建议或地道替代点拨"
}
只输出 JSON。`;

  const user = context
    ? `词块：${chunk}\n上下文背景：\n${context}`
    : `词块：${chunk}`;

  const raw = await chatCompletion(
    [
      { role: 'system', content: sys },
      { role: 'user', content: user },
    ],
    { temperature: 0.2, json: true },
  );

  const parsed = extractJson(raw) as Partial<ChunkExplain> | null;
  const meaning = String(parsed?.meaning ?? '').trim();
  if (!meaning) throw new Error('LLM 返回为空');

  const validTags = new Set(['Standup', 'CodeReview', 'Architecture', 'Tradeoff', 'Communication', 'General']);
  const rawTag = String(parsed?.tag ?? '').trim();
  const tag = (validTags.has(rawTag) ? rawTag : 'General') as ChunkExplain['tag'];

  return {
    meaning,
    tag,
    sweExample: String(parsed?.sweExample ?? '').trim(),
    sweExampleZh: String(parsed?.sweExampleZh ?? '').trim(),
    collocations: Array.isArray(parsed?.collocations) ? parsed!.collocations.map(String) : [],
    tips: String(parsed?.tips ?? '').trim(),
  };
}

export interface OverviewChapter {
  title: string;
  start: number;
  end: number;
  summary: string[];
  keyQuotes: { text: string; start: number; end: number }[];
}

export async function generateOverview(
  segments: { start: number; end: number; text: string }[],
  countHint = 6,
): Promise<OverviewChapter[]> {
  const capped = segments.slice(0, 2000);
  const sys = `你是视频内容分析助手。根据给定的逐字稿（每行格式：<开始秒>-<结束秒> | <文本>），把内容总结成${countHint}个左右的章节分段。严格输出 JSON，格式：
{"chapters":[{"title":"章节标题","start":<开始秒>,"end":<结束秒>,"summary":["要点1","要点2"],"keyQuotes":[{"text":"关键引用","start":<秒>,"end":<秒>}]}]}
要求：章节按时间顺序、不重叠、尽量覆盖全文；start/end 取逐字稿中真实存在的时间；summary 2~4 条；keyQuotes 1~3 条。只输出 JSON。`;
  const user = capped.map((s) => `${s.start}-${s.end} | ${s.text}`).join('\n');
  const raw = await chatCompletion(
    [
      { role: 'system', content: sys },
      { role: 'user', content: user },
    ],
    { temperature: 0.3, json: true },
  );
  const parsed = extractJson(raw) as { chapters?: Record<string, unknown>[] } | null;
  return (parsed?.chapters ?? [])
    .filter((c) => c && typeof c.title === 'string')
    .map((c) => ({
      title: String(c.title),
      start: Number(c.start) || 0,
      end: Number(c.end) || 0,
      summary: Array.isArray(c.summary) ? c.summary.map(String) : [],
      keyQuotes: Array.isArray(c.keyQuotes)
        ? (c.keyQuotes as { text?: string; start?: number; end?: number }[])
            .filter((q) => q && typeof q.text === 'string')
            .map((q) => ({ text: String(q.text), start: Number(q.start) || 0, end: Number(q.end) || 0 }))
        : [],
    }));
}

export async function chatReply(
  context: string,
  history: { role: 'user' | 'assistant'; content: string }[],
): Promise<string> {
  const sys = `你是英语学习助手，帮助用户精读一段内容（文章或视频逐字稿）。回答准确、简洁，可解释语言点、翻译、拓展背景。\n\n【当前内容上下文】\n${context}`;
  const messages: ChatMessage[] = [{ role: 'system', content: sys }, ...history];
  const out = await chatCompletion(messages, { temperature: 0.4 });
  return out.trim();
}
