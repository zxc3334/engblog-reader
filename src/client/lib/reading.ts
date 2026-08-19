/** 阅读页偏好：字号 / 主题，存 localStorage（沿用 tts.rate 的本地存储模式） */

export type ReaderTheme = 'default' | 'sepia' | 'night';

const FONT_KEY = 'reader.fontSize';
const THEME_KEY = 'reader.theme';

export const FONT_SIZES = [16, 18, 20, 22];

export function getReaderFontSize(): number {
  const v = parseInt(localStorage.getItem(FONT_KEY) || '18', 10);
  return FONT_SIZES.includes(v) ? v : 18;
}

export function setReaderFontSize(size: number): void {
  localStorage.setItem(FONT_KEY, String(size));
}

export function getReaderTheme(): ReaderTheme {
  const v = localStorage.getItem(THEME_KEY);
  return v === 'sepia' || v === 'night' ? v : 'default';
}

export function setReaderTheme(theme: ReaderTheme): void {
  localStorage.setItem(THEME_KEY, theme);
}
