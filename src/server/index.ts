import 'dotenv/config';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { initDb } from './db.js';
import { registerRoutes } from './routes.js';
import { startCookieAutoRefresh } from './bilibili.js';
import { getBilibiliCookie, getBilibiliRefreshToken, getSetting, setSetting, deleteSetting } from './settings.js';

const PORT = Number(process.env.PORT || 8080);
const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');

initDb(DATA_DIR);

const app = Fastify({ logger: true });

// IPA 静态音频（手动流式，避免与 SPA 静态服务冲突）
app.get('/static/audio/ipa/:file', (req, reply) => {
  const file = (req.params as { file: string }).file;
  if (!/^[a-zA-Z0-9-]+\.(mp3|ogg|wav)$/.test(file)) {
    return reply.code(400).send({ error: 'bad file' });
  }
  const p = path.join(process.cwd(), 'static', 'audio', 'ipa', file);
  if (!existsSync(p)) return reply.code(404).send({ error: 'not found' });
  const type = file.endsWith('.ogg') ? 'audio/ogg' : file.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg';
  return reply.type(type).send(readFileSync(p));
});

// Podcast 静态音频
app.get('/static/audio/podcasts/:file', (req, reply) => {
  const file = (req.params as { file: string }).file;
  if (!/^[a-zA-Z0-9.-]+\.(m4s|mp3|ogg|wav)$/.test(file)) {
    return reply.code(400).send({ error: 'bad file' });
  }
  const p = path.join(process.cwd(), 'static', 'audio', 'podcasts', file);
  if (!existsSync(p)) return reply.code(404).send({ error: 'not found' });
  const type = file.endsWith('.m4s') ? 'audio/mp4' : file.endsWith('.ogg') ? 'audio/ogg' : file.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg';
  return reply.type(type).send(readFileSync(p));
});

// API 路由
registerRoutes(app);

// B 站 Cookie 自动续期（每小时检查；失败仅 warn 不影响服务）
const cookieRefreshTimer = startCookieAutoRefresh({
  getCookie: getBilibiliCookie,
  getRefreshToken: getBilibiliRefreshToken,
  getUpdatedAt: () => getSetting('bilibili.cookie_updated_at'),
  persist: (cookie, refreshToken, updatedAt) => {
    setSetting('bilibili.cookie', cookie);
    // 原子配对：续期响应未返回新 refresh_token 时删除旧值，避免新旧凭证错配
    if (refreshToken) setSetting('bilibili.refresh_token', refreshToken);
    else deleteSetting('bilibili.refresh_token');
    setSetting('bilibili.cookie_updated_at', updatedAt);
  },
  log: {
    info: (msg: unknown) => app.log.info(msg),
    warn: (msg: unknown) => app.log.warn(msg),
  },
});

// 服务关闭时清理自动续期定时器，避免泄漏
app.addHook('onClose', async () => {
  clearInterval(cookieRefreshTimer);
});

// 生产环境：服务前端构建产物 + SPA 回退
const clientDist = path.join(process.cwd(), 'dist/client');
if (existsSync(path.join(clientDist, 'index.html'))) {
  app.register(fastifyStatic, { root: clientDist, prefix: '/' });
  app.setNotFoundHandler((req, reply) => {
    if (req.method === 'GET' && !req.url.startsWith('/api/')) {
      return reply.sendFile('index.html');
    }
    return reply.code(404).send({ error: 'Not Found' });
  });
}

app
  .listen({ port: PORT, host: '0.0.0.0' })
  .then((addr) => app.log.info(`subway-english listening on ${addr}`))
  .catch((err) => {
    app.log.error(err);
    process.exit(1);
  });
