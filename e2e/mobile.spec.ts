import { expect } from '@playwright/test';
import { test } from './fixture';
import AxeBuilder from '@axe-core/playwright';

// ── 移动端专属用例（仅在 mobile project 下运行）──────────────────
// 使用场景是地铁通勤手机，重点验证：无横向溢出、触控可用、小屏对比度。

test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', '仅在 mobile project 下运行');
});

test('首页移动端布局：无横向滚动、导航入口可达', async ({ page, aiAssert }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  // 硬断言：文档宽度不得超过视口（无横向滚动条）
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  await aiAssert(
    '这是手机竖屏页面：顶部有导航栏（包含主页、音标、文章等入口，可左右滑动查看全部），下方是学习主页内容，页面布局完整没有被横向裁切',
  );
});

test('设置页表单在触屏下可用：输入框可聚焦输入、按钮在屏内', async ({ page, aiAssert }) => {
  await page.goto('/#/settings');
  await page.waitForLoadState('networkidle');
  // 触控可用性：直接定位 API Key 输入框（type=password）聚焦并输入
  const keyInput = page.locator('input[type="password"]').first();
  await keyInput.tap();
  await keyInput.fill('sk-mobile-touch-test');
  await expect(keyInput).toHaveValue('sk-mobile-touch-test');
  // 清空，避免污染已保存的 Key（留空表示保持不变）
  await keyInput.fill('');
  await aiAssert(
    '设置页表单完整显示在屏幕宽度内：能看到 Base URL、模型、API Key 输入框和「保存」「测试连接」按钮，没有任何控件被横向截断',
  );
});

test('移动端（393px）设置页文字对比度达标', async ({ page }) => {
  await page.goto('/#/settings');
  await page.waitForLoadState('networkidle');
  const results = await new AxeBuilder({ page })
    .withRules(['color-contrast'])
    .analyze();
  expect(results.violations).toEqual([]);
});
