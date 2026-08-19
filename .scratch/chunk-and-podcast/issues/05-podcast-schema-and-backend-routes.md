# 05 — Podcast Schema & Backend Routes

**What to build:**
Create podcast database tables (`podcasts` and `podcast_segments`) with automatic migration in `src/server/db.ts`. Provide endpoints to list, get, import, and delete podcast episodes with timestamped segments. Include preset engineering podcast episodes for out-of-the-box learning.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] Add `podcasts` table (`id, title, show_name, audio_url, cover_url, duration, description, created_at, updated_at`) and `podcast_segments` table (`id, podcast_id, seq, start, end, text_en, text_zh`) in `src/server/db.ts`
- [ ] Seed default preset engineering podcast episodes (Syntax.fm Modern Web Apps, Daily Standup sample, Architecture Trade-off debate)
- [ ] Implement `GET /api/podcasts` and `GET /api/podcasts/:id` routes in `src/server/routes.ts`
- [ ] Implement `POST /api/podcasts/import` (supporting URL + segments text/VTT) and `DELETE /api/podcasts/:id`
