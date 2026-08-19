# 地铁英语 · Subway English

面向地铁通勤场景的个人英语学习 Web：**音标卡片 + 技术文章精读 + B 站视频精读**。
单进程、SQLite 存储、可部署在 1GB 内存的服务器上。

完整需求与设计见 [SPEC.md](./SPEC.md)。

## 功能

- **音标卡片**：44 个英语音标 + 示例词，卡片可发音（静态音频优先，否则浏览器朗读示例词）。
- **技术文章阅读器**：导入链接 → 抓取正文 → 划线翻译 / 批注（含完整上下文）/ 朗读。
- **视频精读（B 站）**：导入 BV 链接 → 逐字稿 → 双语对照 → Overview 分段总结 → 划线 AI 问答 + 语境化笔记。
- **AI**：所有翻译 / 对话 / Overview 走你自配的 OpenAI 兼容 API Key（DeepSeek / OpenAI / Kimi / Qwen / GLM 等）。

## 技术栈

React + TypeScript + Vite（前端） · Node.js + Fastify + node:sqlite（后端） · 内置 `node:sqlite`，无原生编译依赖。

## 快速开始

```bash
# 1. 安装依赖
pnpm install          # 或 npm install

# 2. 开发模式（前端 5173 + 后端 8080，前端代理 /api）
pnpm dev

# 3. 打开 http://localhost:5173
```

首次使用：到「设置」页填入 LLM Base URL / 模型 / API Key，点「测试连接」。

## 生产构建与运行

```bash
pnpm build            # vite build（前端）+ tsc（后端）
pnpm start            # node dist/server/index.js，访问 http://localhost:8080
```

环境变量（可选，见 `.env.example`）：`PORT`、`DATA_DIR`、`SECRET`（用于加密存储 API Key）。

## 音标静态音频（可选）

默认音标卡片用浏览器朗读示例词。若要预生成静态音标音频：

```bash
# 方案 A：Azure SSML 音素合成（推荐，需 Azure 语音服务）
AZURE_SPEECH_KEY=xxx AZURE_SPEECH_REGION=eastus pnpm generate:ipa

# 方案 B：无 Azure 时，用 Google 翻译 TTS 朗读示例词兜底
pnpm generate:ipa
```

生成结果在 `static/audio/ipa/*.mp3`，前端自动优先播放。

## 目录结构

```
src/server/   后端（Fastify 路由、AI、B 站客户端、文章抽取、SQLite）
src/client/   前端（React 页面、组件、API 客户端）
src/server/data/ipa.ts   44 音标数据
scripts/      音标音频预生成脚本
static/       静态资源（预生成音频）
```

## 说明与限制

- 视频精读首版仅支持 B 站；B 站 AI 字幕通常需要登录 Cookie（在设置页可选填入）。
- 视频无字幕时暂无 ASR 兜底（规划 P2）。
- 文章正文由 Readability 抽取并清洗，仅作个人本地阅读缓存。
