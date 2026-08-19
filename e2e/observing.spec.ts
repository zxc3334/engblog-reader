import { test } from './fixture';

// ── 第三类：目标是一闪而过的东西 ──────────────────────────────────
// startObserving 在操作过程中连续采样页面帧，stop 后得到整段「录像」，
// 再对录像做 AI 断言 —— 即使中间状态只存在几百毫秒也能被抓到。

test('「测试连接」期间按钮应出现「测试中…」的过渡状态', async ({ agentForPage, page }) => {
  // 涉及真实 LLM 调用 + 录像断言，放宽超时
  test.setTimeout(120_000);
  // 采样间隔默认 1s；Key 无效时请求 300ms 就返回，「测试中…」会被漏采。
  // 用 route 把响应延迟 1.5s，保证过渡态至少被采到一帧
  await page.route('**/api/settings/test', async (route) => {
    const res = await route.fetch();
    await new Promise((r) => setTimeout(r, 1500));
    await route.fulfill({ response: res });
  });
  await page.goto('/#/settings');
  // 等表单完全加载再开始录像，避免把页面初始渲染的「加载中…」混入帧序列干扰断言
  await page.getByRole('button', { name: '测试连接' }).waitFor({ timeout: 15_000 });

  const agent = await agentForPage();
  // 最小采样间隔 200ms，尽量不漏掉短促的过渡态
  const observer = await agent.startObserving({ intervalMs: 200, maxFrames: 60 });

  try {
    // 点击「测试连接」：按钮文字会短暂变成「测试中…」，
    // 期间后端真实调用一次 LLM，最后出现成功或失败提示
    await page.getByRole('button', { name: '测试连接' }).click();
    // 等任一结果出现（成功 / 各类失败文案；断言重点是「测试中…」过渡态）
    await page
      .locator('text=/连接成功|请求失败/')
      .first()
      .waitFor({ timeout: 60_000 });
    // 结果消息渲染与 waitFor 命中之间存在竞态，再等一会确保它被采样进录像
    await page.waitForTimeout(1500);

    const observation = await observer.stop();
    try {
      await observation.aiAssert(
        '在这段录像中：「测试连接」按钮在部分帧里显示为「测试中…」（加载/禁用状态），并且录像末尾页面上出现了一条结果消息（「连接成功」提示或错误提示均可）',
      );
    } finally {
      await observation.dispose();
    }
  } finally {
    await observer.dispose();
  }
});

test('进入设置页的瞬间曾出现「加载中…」占位', async ({ agentForPage, page }) => {
  // 本地后端响应太快（十几毫秒），「加载中…」一闪而过采样不到；
  // 用 route 拦截把 /api/settings 延迟 2 秒，让加载状态稳定可见、必被采到
  await page.route('**/api/settings', async (route) => {
    await new Promise((r) => setTimeout(r, 2000));
    await route.continue();
  });

  const agent = await agentForPage();
  const observer = await agent.startObserving();

  try {
    await page.goto('/#/settings');
    await page.getByText('Base URL').waitFor({ timeout: 15_000 });
    // 等表单稳定渲染并被采样到，再停止录像
    await page.waitForTimeout(1500);

    const observation = await observer.stop();
    try {
      await observation.aiAssert(
        '在这段录像中：页面在显示完整设置表单之前，曾短暂显示过「加载中…」的占位文字；最终页面稳定显示设置表单',
      );
    } finally {
      await observation.dispose();
    }
  } finally {
    await observer.dispose();
  }
});
