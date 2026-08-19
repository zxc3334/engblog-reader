# Spec: 程序员外企英语「词块（Chunk）积累与技术播客（Podcast）精听」系统

## Problem Statement

学习者希望进入外企担任软件工程师，但在日常英语学习中面临以下核心痛点：
1. **孤立背词脱离实战**：机械记忆单词难以转化为外企高频工作场景（Daily Standup 敏捷站会、PR / Code Review 代码审查、Architecture 架构方案评审、Trade-off 技术权衡、1-on-1 与跨部门沟通）中自然脱口而出的地道表达。
2. **被动看懂并非真正掌握**：传统划线笔记只是单纯看一遍中文翻译，复习时缺乏主动提取（Active Recall）训练，进入真实沟通场景时依然卡壳。
3. **缺少场景归类与检索**：划线记录散乱无序，无法在面试前或站会前进行专项场景突击。
4. **视频学习割裂且不适合通勤**：原有的 B 站视频功能无法在同一页面实现声画与字幕毫秒级同步，且在地铁通勤场景下长时间盯视频容易眩晕耗电，无法满足随时随地听力与口语跟读（Shadowing）训练需求。

## Solution

在 `subway_english` 架构上构建两大核心子系统：
1. **外企程序员词块（Chunk）积累与实战系统**：
   - **AI 场景深度解析**：选词/短语即刻触发面向硅谷架构师与外企英语标准的深度解析，输出场景标签、外企工作真实造句、常见搭配与地道替代。
   - **5 大高频场景标签**：支持 `Standup` (站会), `CodeReview` (代码审查), `Architecture` (架构设计), `Tradeoff` (技术权衡), `Communication` (职场协作), `General` (通用)。
   - **完形填空（Cloze）挖空回忆复习**：Daily Review 中支持遮挡词块进行主动记忆测试，搭配指数衰减 SRS 调度。
   - **我的词块库（Chunk Bank）**：按场景标签与关键词分类检索、发音跟读与原文溯源。
2. **技术播客/音频精听播放器（Podcast Reader）**：
   - 将现有视频模块升级为 Audio-first 模式，支持音频直链（CDN）与时间戳字幕导入。
   - **歌词流实时双向同步**：播放时当前句高亮居中平滑滚动，点击任意句子毫秒级跳转。
   - **影子跟读（Shadowing）与 A-B 单句循环**：单句反复重播打磨发音肌肉记忆。
   - **Auto-Pause 句末自动停顿**：每句播完暂停，留出复述与理解时间。
   - **MediaSession 锁屏控制中心**：支持手机锁屏/后台播客播放与按键盲操。
   - **听划即存**：音频字幕中划选词块一键存入今日复习队列。

## User Stories

1. As a software engineer preparing for foreign company interviews, I want to highlight any English phrase in technical articles and get instant AI analysis on how it is used in Standups, Code Reviews, or Architecture discussions, so that I learn actionable workplace chunks instead of isolated words.
2. As a learner in reading mode, I want the AI chunk analysis to give me realistic SWE example sentences and common collocations, so that I can immediately apply them in my PR comments and technical design docs.
3. As a developer reviewing my daily cards, I want a "Cloze Mode" (完形填空挖空回忆) on the Daily Review page that hides the chunk in the original sentence (`[ _____ ? _____ ]`), so that my brain is forced to actively recall the expression before checking the answer.
4. As a candidate getting ready for a mock interview, I want to filter my Daily Review and Chunk Bank by scenario tags (e.g. only review `#Standup` or `#Architecture` chunks), so that I can do targeted speaking drills.
5. As a commuter on the subway, I want to listen to English tech podcasts (e.g. Syntax.fm, Changelog) with synchronized subtitle scrolling and paragraph highlighting, so that I can train my listening comprehension without getting dizzy watching videos.
6. As a non-native speaker training my pronunciation and rhythm, I want an "A-B Single Sentence Loop" (单句循环) mode in the podcast player, so that I can shadow and mimic the native speaker's intonation repeatedly.
7. As a learner who needs time to digest spoken English, I want an "Auto-Pause" mode that automatically halts after each sentence, so that I have time to repeat the sentence aloud before moving to the next.
8. As a mobile commuter with my phone in my pocket, I want lockscreen audio playback controls (Play/Pause/Skip) powered by the Media Session API, so that I can control listening without constantly looking at my screen.
9. As an avid listener of engineering podcasts, I want to import podcast episodes by audio URL and subtitle text/VTT, so that I can practice listening with real-world tech discussions.
10. As a user reviewing my notes, I want to search through my Chunk Bank with keyword matching and hear text-to-speech pronunciation for any chunk, so that I can refresh my memory on demand.

## Implementation Decisions

1. **Database Schema Evolution**:
   - `annotations` table: Add `tag TEXT DEFAULT 'General'` column, add index `idx_annotations_tag`.
   - `podcasts` table: Store `id, title, show_name, audio_url, cover_url, duration, description, created_at, updated_at`.
   - `podcast_segments` table: Store `id, podcast_id, seq, start, end, text_en, text_zh`.
   - Automatic migration on startup inside `initDb`.

2. **AI Workplace Chunk Analysis Service**:
   - Add `explainChunk(chunk, context)` in `src/server/ai.ts`.
   - Structured JSON prompt returning `meaning`, `tag` (one of `Standup`, `CodeReview`, `Architecture`, `Tradeoff`, `Communication`, `General`), `sweExample`, `sweExampleZh`, `collocations`, `tips`.

3. **Backend API Contracts**:
   - `POST /api/ai/chunk-explain`: `{ chunk, context }` -> `ChunkExplain`
   - `POST /api/annotations`: Accepts `tag`
   - `GET /api/annotations`: Supports `?tag=...` & `?q=...`, returns `{ items, tagCounts }`
   - `GET /api/review/today`: Returns `tag` for each annotation
   - `GET /api/podcasts`: List all podcast episodes
   - `GET /api/podcasts/:id`: Return podcast details with sorted segments and annotations
   - `POST /api/podcasts/import`: Import podcast via audioUrl and title/subtitles
   - `DELETE /api/podcasts/:id`: Delete episode and its segments/annotations

4. **Frontend Componentry & State Management**:
   - `SelectionPopover`: Add mode toggle for `translate` / `chunk-explain` / `note`, with one-click tag selector and "✓ 存词块+复习".
   - `ReviewPage`: Add Cloze mode toggle, render mystery box `[ _____ ? _____ ]` with reveal on click/flip, display tag badges, support tag filtering.
   - `NotesPage`: Redesign into Chunk Bank with tag pills, search bar, TTS speech triggers, and count badges.
   - `PodcastReaderPage`: Modern HTML5 audio player, timeupdate listener syncing active sentence, click-to-seek, A-B sentence loop, Auto-Pause logic, playbackRate controls (0.75x - 1.5x), and MediaSession lockscreen metadata binding.
   - `PodcastsPage`: Card list for podcast episodes with preset engineering episodes (Syntax.fm, Daily Standup sample, System Design debate).

5. **Responsive & Mobile H5 Adaptation**:
   - Sticky audio playback bar on mobile.
   - Mobile-friendly touch targets (min 44px) for Loop, Pause, and Cloze buttons.
   - Smooth auto-scrolling with `behavior: 'smooth', block: 'center'`.

## Testing Decisions

- Test external behavior end-to-end:
  - TypeScript type validation across server and client (`npm run typecheck`).
  - Vite production bundle build (`npx vite build`).
  - Server startup and endpoint verification for chunk explain, annotations filtering, and podcast playback routes.
  - UI state machine tests for Cloze reveal, A-B sentence loop bounds, and tag filter transitions.

## Out of Scope

- Real-time live microphone speech scoring via heavy AI models on the 1GB server (TTS and browser speech synthesis / Shadowing are prioritized).
- Video DRM decryption or heavy video re-encoding (focused on lightweight audio streaming and CDN links).

## Further Notes

- All audio streams use external CDN URLs or lightweight static audio paths to strictly maintain 0-load on the 1GB RAM / single-core server.
- Uses standard HTML5 `<audio>` element with native browser acceleration.
