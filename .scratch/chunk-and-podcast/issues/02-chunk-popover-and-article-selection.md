# 02 — Chunk Popover & Workplace Scenario Selection

**What to build:**
Enhance the text selection popover (`SelectionPopover.tsx`) in article reader and podcast reader so users can trigger AI chunk analysis with 1 click, view rich workplace usage tips, select scenario tags, and save directly into the Daily Review queue with full context.

**Blocked by:** 01 — Chunk Backend Schema & AI Explainer

**Status:** ready-for-agent

- [ ] Add "💡 词块解析" button and mode to `SelectionPopover.tsx`
- [ ] Display AI analysis result: meaning, scenario tag badge, SWE workplace example, and collocations
- [ ] Allow switching/selecting scenario tags (`Standup`, `CodeReview`, `Architecture`, `Tradeoff`, `Communication`, `General`)
- [ ] Provide one-click "✓ 存入词块库" button that saves translation, rich notes, and tag to `/api/annotations`
