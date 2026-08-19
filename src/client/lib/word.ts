/** 点词即查：从折叠光标处扩出单词与整句，并支持临时高亮 */

const WORD_CHAR = /[a-zA-Z'’-]/;

export interface WordHit {
  word: string;
  sentence: string;
  node: Text;
  start: number;
  end: number;
}

/** 选区折叠时，从光标位置向两侧扩出英文单词，并扩到句界取整句 */
export function getWordAtCaret(): WordHit | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return null;
  const node = sel.anchorNode;
  if (!node || node.nodeType !== Node.TEXT_NODE) return null;
  const text = node.textContent || '';

  // 光标可能落在词后一格，先回退一位尝试
  let i = sel.anchorOffset;
  if (i >= text.length || !WORD_CHAR.test(text[i])) i -= 1;
  if (i < 0 || !WORD_CHAR.test(text[i])) return null;

  let start = i;
  let end = i;
  while (start > 0 && WORD_CHAR.test(text[start - 1])) start--;
  while (end < text.length - 1 && WORD_CHAR.test(text[end + 1])) end++;
  const word = text.slice(start, end + 1).replace(/^['’-]+|['’-]+$/g, '');
  if (!/[a-zA-Z]/.test(word) || word.length > 45) return null;

  // 句界：向两侧扩到 .!?… 为止
  let sStart = start;
  let sEnd = end;
  while (sStart > 0 && !/[.!?…]/.test(text[sStart - 1])) sStart--;
  while (sEnd < text.length - 1 && !/[.!?…]/.test(text[sEnd])) sEnd++;
  const sentence = text.slice(sStart, sEnd + 1).replace(/\s+/g, ' ').trim();

  return { word, sentence: sentence || word, node: node as Text, start, end: end + 1 };
}

/** 给命中的单词包一层临时高亮 span（返回以便关闭弹窗时还原） */
export function wrapWord(hit: WordHit): HTMLSpanElement | null {
  try {
    const range = document.createRange();
    range.setStart(hit.node, hit.start);
    range.setEnd(hit.node, hit.end);
    const span = document.createElement('span');
    span.className = 'word-flash';
    range.surroundContents(span);
    return span;
  } catch {
    return null;
  }
}

/** 拆除高亮 span，还原文本节点 */
export function unwrapWord(span: HTMLSpanElement | null): void {
  if (!span || !span.parentNode) return;
  const parent = span.parentNode;
  while (span.firstChild) parent.insertBefore(span.firstChild, span);
  parent.removeChild(span);
  parent.normalize();
}
