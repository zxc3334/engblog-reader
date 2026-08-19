import { test as base } from '@playwright/test';
import { PlaywrightAiFixture, type PlayWrightAiFixtureType } from '@midscene/web/playwright';

// 共享的 midscene fixture：提供 ai / aiTap / aiAssert / agentForPage 等
// cache：相同页面 + 相同指令的 AI 结果复用缓存，避免重复消耗 token
export const test = base.extend<PlayWrightAiFixtureType>(
  PlaywrightAiFixture({ cache: { id: 'user-admin' } }),
);
export { expect } from '@playwright/test';
