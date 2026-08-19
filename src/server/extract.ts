import { Readability } from '@mozilla/readability';
import { JSDOM } from 'jsdom';

export interface ExtractedArticle {
  title: string;
  author: string | null;
  contentHtml: string;
  contentText: string;
  coverUrl: string | null;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function extractArticle(html: string, url: string): Promise<ExtractedArticle> {
  const dom = new JSDOM(html, { url });
  const doc = dom.window.document as any;
  const reader = new Readability(doc);
  const parsed = reader.parse();
  const ogImage: string | null =
    doc.querySelector?.('meta[property="og:image"]')?.getAttribute('content') || null;
  const fallbackTitle: string = (doc.title as string) || url;

  if (!parsed) {
    const text = ((doc.body?.textContent as string) || '').replace(/\s+/g, ' ').trim();
    return {
      title: fallbackTitle,
      author: null,
      contentHtml: `<p>${escapeHtml(text)}</p>`,
      contentText: text,
      coverUrl: ogImage,
    };
  }

  return {
    title: parsed.title || fallbackTitle,
    author: parsed.byline || null,
    contentHtml: parsed.content || '',
    contentText: (parsed.textContent || '').trim(),
    coverUrl: ogImage,
  };
}
