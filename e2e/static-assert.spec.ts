import { test } from './fixture';

// ── 第一类：页面本身就是对/错的，一句断言就完事 ──────────────────

test('首页顶栏应包含全部七个导航入口', async ({ aiAssert, page }) => {
  await page.goto('/');
  const narrow = (page.viewportSize()?.width ?? 1280) <= 600;
  if (!narrow) {
    await aiAssert(
      '页面顶部导航栏应同时显示以下七个入口：主页、音标、文章、视频、复习、笔记、设置',
    );
    return;
  }
  // 窄屏下导航条横向滚动，只断言可见入口与布局完整性（其余入口在 mobile.spec 中验证可达）
  await aiAssert(
    '页面顶部导航栏显示了主页、音标、文章等入口，导航条为单行横向布局，没有折行也没有溢出屏幕',
  );
});

test('音标页应展示完整的音标卡片网格', async ({ aiAssert, page }) => {
  await page.goto('/#/ipa');
  await aiAssert(
    '页面展示音标卡片网格，卡片数量为 44 张，每张卡片上有音标符号（如 /æ/、/iː/ 之类）',
  );
});

test('设置页应展示完整的 LLM 配置表单', async ({ aiAssert, page }) => {
  await page.goto('/#/settings');
  await aiAssert(
    '页面显示「设置」标题和 LLM 配置表单，包含 Base URL、模型、API Key 三个输入框，以及「保存」和「测试连接」两个按钮',
  );
});
