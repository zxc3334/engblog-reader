import { test } from './fixture';

// ── 第二类：先交互，把页面推到目标状态，再断言 ──────────────────

test('导航切换：从首页进入音标页', async ({ aiTap, aiAssert, page }) => {
  await page.goto('/');
  await aiTap('顶部导航栏里的「音标」入口');
  await aiAssert(
    '当前页面已切换到音标学习页，展示音标卡片（卡片上有音标符号，如 /æ/、/iː/），且导航栏中「音标」处于选中状态',
  );
});

test('设置页点保存后出现「已保存」提示', async ({ aiTap, aiAssert, page }) => {
  await page.goto('/#/settings');
  await aiTap('「保存」按钮');
  await aiAssert('表单下方出现了「已保存」的成功提示文字');
});

test('设置页保存后刷新页面，API Key 仍显示已设置且不回显明文', async ({ aiTap, aiAssert, page }) => {
  await page.goto('/#/settings');
  await aiTap('「保存」按钮');
  await page.reload();
  await page.waitForLoadState('networkidle');
  await aiAssert(
    'API Key 输入框旁有「已设置」字样的标记；输入框内部没有回显真实的密钥内容，框内若只有灰色的占位提示文字（如 sk-…）不算回显密钥',
  );
});
