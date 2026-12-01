import { JSDOM } from 'jsdom';
import { lineAt, splitCode } from './prose';
import type { ParsedQuestion, ValidationError } from './types';

const FENCE_MERMAID = /^ {0,3}(`{3,}|~{3,})mermaid[ \t]*$/;

/** Các khối ```mermaid trong một đoạn markdown: mã bên trong và số dòng của dòng mở fence. */
export function mermaidBlocks(md: string, startLine: number): { code: string; line: number }[] {
  return splitCode(md)
    .filter((s) => s.isCode && FENCE_MERMAID.test(s.text.split('\n')[0]))
    .map((s) => {
      const lines = s.text.split('\n');
      const fence = FENCE_MERMAID.exec(lines[0])![1];
      const last = lines.length - 1;
      const closed = last > 0 && new RegExp(`^[ \\t]*${fence[0] === '`' ? '`' : '~'}{${fence.length},}[ \\t]*$`).test(lines[last]);
      return { code: lines.slice(1, closed ? last : undefined).join('\n'), line: lineAt(md, s.offset, startLine) };
    });
}

interface MermaidParser {
  parse(text: string): Promise<unknown>;
}

let mermaidP: Promise<MermaidParser> | undefined;

/**
 * Nạp mermaid trong Node. DOMPurify của mermaid cần `window` lúc import, nên dựng một DOM jsdom
 * trước khi import (không có DOM thì nhãn có ngoặc kép bị báo lỗi sai: "DOMPurify.addHook is not a function").
 */
function loadMermaid(): Promise<MermaidParser> {
  mermaidP ??= (async () => {
    if (typeof window === 'undefined') {
      const dom = new JSDOM('<!doctype html><html><body></body></html>');
      Object.assign(globalThis, { window: dom.window, document: dom.window.document });
    }
    return (await import('mermaid')).default as MermaidParser;
  })();
  return mermaidP;
}

/**
 * Parse thử mọi sơ đồ Mermaid của câu (cả vi và en). Chỉ kiểm cú pháp, không vẽ.
 * `npm run content` không làm bước này; sơ đồ được vẽ thật ở `npm run e2e:noi-dung`.
 */
export async function kiemMermaid(q: ParsedQuestion): Promise<ValidationError[]> {
  const errors: ValidationError[] = [];
  for (const lang of ['vi', 'en'] as const) {
    const b = q.blocks[lang];
    if (!b) continue;
    for (const { code, line } of mermaidBlocks(b.content, b.startLine)) {
      const mermaid = await loadMermaid();
      try {
        await mermaid.parse(code);
      } catch (e) {
        const msg = String((e as Error)?.message ?? e).replace(/\s+/g, ' ').trim().slice(0, 300);
        errors.push({ file: q.file, line, rule: 'mermaid', message: `Sơ đồ (${lang}) không parse được: ${msg}` });
      }
    }
  }
  return errors;
}
