# 06 — Podcast Reader & Interactive Player

**What to build:**
Create `PodcastReaderPage.tsx` featuring a native HTML5 audio player. Implement real-time `timeupdate` synchronization where the currently playing sentence automatically highlights and scrolls smoothly into the viewport center. Clicking any sentence immediately seeks the audio to that exact timestamp.

**Blocked by:** 05 — Podcast Schema & Backend Routes

**Status:** ready-for-agent

- [ ] Create `PodcastReaderPage.tsx` with native HTML5 `<audio>` player
- [ ] Bind `timeupdate` to determine active segment and auto-scroll active sentence to center
- [ ] Implement click-to-seek: tapping any sentence updates `audio.currentTime` and plays
- [ ] Toggle bilingual views: Only English / English + Chinese / Only Chinese
