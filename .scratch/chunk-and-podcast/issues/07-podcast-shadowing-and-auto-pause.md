# 07 — Podcast Shadowing, Auto-Pause & MediaSession

**What to build:**
Equip the podcast player with oral speaking breakthrough tools: A-B single sentence repeat loop (for shadowing pronunciation mimicry), Auto-Pause mode (automatically pausing after each sentence for comprehension and verbal repetition), playback speed control (0.75x ~ 1.5x), and MediaSession lockscreen background playback integration. Allow highlighting any phrase in the transcript to save into Daily Review.

**Blocked by:** 06 — Podcast Reader & Interactive Player

**Status:** ready-for-agent

- [ ] Implement "🔄 单句循环 (A-B Loop)" mode: repeat active sentence bounds indefinitely
- [ ] Implement "⏸ 句末停顿 (Auto-Pause)" mode: pause audio at the end of each segment
- [ ] Add playback speed slider / quick buttons (0.75x, 0.9x, 1.0x, 1.25x, 1.5x)
- [ ] Bind `navigator.mediaSession` metadata and action handlers for mobile lockscreen controls
- [ ] Support text selection in transcript with `SelectionPopover` to extract chunks with audio timestamp
