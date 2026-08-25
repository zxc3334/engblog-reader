import 'dotenv/config';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { initDb } from './db.js';
import { registerRoutes } from './routes.js';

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
