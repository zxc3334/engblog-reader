# 03 — Cloze Mode & Scenario Filtering in Daily Review

**What to build:**
Upgrade `ReviewPage.tsx` with an active recall "Cloze Mode" (完形填空挖空回忆). When enabled, the chunk within the context sentence is masked with `[ _____ ? _____ ]`. Users actively recall the expression before clicking to reveal the chunk and listen to pronunciation. Add scenario tag badges and top-level scenario tag filters.

**Blocked by:** 01 — Chunk Backend Schema & AI Explainer, 02 — Chunk Popover & Workplace Scenario Selection

**Status:** ready-for-agent

- [ ] Add Cloze mode toggle (挖空回忆模式) in `ReviewPage.tsx`
- [ ] Replace chunk text in context with styled mystery box `[ _____ ? _____ ]` in Cloze mode
- [ ] Click-to-reveal or flip card animation to uncover the chunk and play TTS pronunciation
- [ ] Render scenario tag badge (e.g. `[🏷️ #Standup]`, `[🏷️ #CodeReview]`) on each card
- [ ] Add tag filter bar at top of Review page for targeted scenario review drills
