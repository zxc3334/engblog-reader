// 为无内置类型声明的第三方包提供最小类型（避免额外 @types 依赖与 DOM lib 冲突）
declare module 'jsdom' {
  export class JSDOM {
    constructor(html?: string, options?: Record<string, unknown>);
    window: { document: unknown };
  }
}

declare module '@mozilla/readability' {
  export interface ReadabilityParseResult {
    title?: string;
    byline?: string;
    content?: string;
    textContent?: string;
    length?: number;
    excerpt?: string;
    siteName?: string;
    lang?: string;
  }
  export class Readability {
    constructor(doc: unknown, options?: Record<string, unknown>);
    parse(): ReadabilityParseResult | null;
  }
}
