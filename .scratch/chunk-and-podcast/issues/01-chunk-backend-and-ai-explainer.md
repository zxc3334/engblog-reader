# 01 — Chunk Backend Schema & AI Explainer

**What to build:**
Enable workplace chunk extraction and AI-powered scenario analysis on the backend. Provide endpoints for deep contextual chunk analysis tailored for foreign company software engineers (identifying scenario tags like Standup, CodeReview, Architecture, Tradeoff, Communication, plus realistic workplace example sentences and collocations) and store chunk tags in the database with search and filtering support.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] Add `tag TEXT DEFAULT 'General'` column to `annotations` table and create index `idx_annotations_tag` in `src/server/db.ts`
- [ ] Implement `explainChunk(chunk, context)` in `src/server/ai.ts` returning structured JSON (`meaning`, `tag`, `sweExample`, `sweExampleZh`, `collocations`, `tips`)
- [ ] Implement `POST /api/ai/chunk-explain` route in `src/server/routes.ts`
- [ ] Extend `POST /api/annotations` to accept `tag` field
- [ ] Extend `GET /api/annotations` to support `?tag=...` filter and `?q=...` search, returning `{ items, tagCounts }`
- [ ] Extend `GET /api/review/today` to return `tag` in response items
