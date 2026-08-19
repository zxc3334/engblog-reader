import { expect } from '@playwright/test';
import { test } from './fixture';
import AxeBuilder from '@axe-core/playwright';

// ── 视觉对比度（axe-core）─────────────────────────────────────────
// 本应用没有暗色模式切换，因此对当前（亮色）主题做 WCAG color-contrast 检查。

test('设置页文字对比度达标', async ({ page, aiTap }) => {
  await page.goto('/');
  await aiTap('顶部导航栏里的「设置」入口');
  const results = await new AxeBuilder({ page })
    .withRules(['color-contrast'])
    .analyze();
  expect(results.violations).toEqual([]);
});

test('音标页文字对比度达标', async ({ page }) => {
  await page.goto('/#/ipa');
  await page.waitForLoadState('networkidle');
  const results = await new AxeBuilder({ page })
    .withRules(['color-contrast'])
    .analyze();
  expect(results.violations).toEqual([]);
});
