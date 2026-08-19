export interface SelectionInfo {
  quote: string;
  before: string;
  after: string;
  positionRef: Record<string, unknown>;
  rect: DOMRect;
}

const BLOCK_TAGS = /^(P|H1|H2|H3|H4|H5|H6|LI|BLOCKQUOTE|PRE|DIV|TD)$/;

/** 读取当前选中文本及其上下文（用于划线翻译/批注） */
export function getSelectionInfo(): SelectionInfo | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const quote = sel.toString().trim();
  if (!quote) return null;

  const range = sel.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) return null;

  let node: Node | null = range.startContainer;
  let block: Element | null =
    node && node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element | null);
  while (block && !BLOCK_TAGS.test(block.tagName)) block = block.parentElement;

  const blockText = block?.textContent || quote;
  const idx = blockText.indexOf(quote);
  let before = '';
  let after = '';
  if (idx >= 0) {
    before = blockText.slice(0, idx);
    after = blockText.slice(idx + quote.length);
  } else {
    before = blockText;
  }

  const prev = block?.previousElementSibling?.textContent?.trim() || '';
  const next = block?.nextElementSibling?.textContent?.trim() || '';

  // context_before：前一块全文 + 当前块 quote 之前的文字
  before = `${prev} ${before}`.replace(/\s+/g, ' ').slice(-500).trim();
  // context_after：当前块 quote 之后的文字 + 后一块全文
  after = `${after} ${next}`.replace(/\s+/g, ' ').slice(0, 500).trim();

  return { quote, before, after, positionRef: { quote }, rect };
}


/** 在容器内滚动到首个匹配文本并高亮 */
export function highlightAndScroll(container: HTMLElement, quote: string): void {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);
  let found: Node | null = null;
  while (walker.nextNode()) {
    const idx = walker.currentNode.nodeValue?.indexOf(quote) ?? -1;
    if (idx >= 0) {
      found = walker.currentNode;
      break;
    }
  }
  if (!found) return;
  const idx = found.nodeValue!.indexOf(quote);
  const range = document.createRange();
  range.setStart(found, idx);
  range.setEnd(found, idx + quote.length);
  const rect = range.getBoundingClientRect();
  window.scrollTo({ top: window.scrollY + rect.top - 120, behavior: 'smooth' });
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

export interface TargetItem {
  target_type: string;
  article_id?: number | null;
  video_id?: number | null;
  podcast_id?: number | null;
}

export function getTargetLink(item: TargetItem): string {
  if (item.target_type === 'podcast' && item.podcast_id) return `#/podcasts/${item.podcast_id}`;
  if (item.target_type === 'video' && item.video_id)     return `#/videos/${item.video_id}`;
  if (item.article_id) return `#/articles/${item.article_id}`;
  return '#/dashboard';
}
