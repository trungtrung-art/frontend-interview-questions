export interface Segment {
  text: string;
  isCode: boolean;
  /** Vị trí ký tự đầu tiên của đoạn trong chuỗi gốc. */
  offset: number;
}

/** Fenced code (```…```) hoặc inline code (`…`). */
const CODE_RE = /^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\1[ \t]*$|(?![\s\S]))|`[^`\n]+`/gm;

export function splitCode(md: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of md.matchAll(CODE_RE)) {
    const i = m.index!;
    if (i > last) out.push({ text: md.slice(last, i), isCode: false, offset: last });
    out.push({ text: m[0], isCode: true, offset: i });
    last = i + m[0].length;
  }
  if (last < md.length) out.push({ text: md.slice(last), isCode: false, offset: last });
  return out;
}

/** Áp `fn` lên phần văn xuôi, giữ nguyên code. */
export function mapProse(md: string, fn: (prose: string) => string): string {
  return splitCode(md)
    .map((s) => (s.isCode ? s.text : fn(s.text)))
    .join('');
}

/** Thay mọi ký tự trong code bằng khoảng trắng (giữ \n), để regex trên văn xuôi giữ đúng vị trí. */
export function maskCode(md: string): string {
  return splitCode(md)
    .map((s) => (s.isCode ? s.text.replace(/[^\n]/g, ' ') : s.text))
    .join('');
}

/** Số dòng (tính từ 1) của ký tự thứ `index`, biết dòng đầu của `text` là `startLine`. */
export function lineAt(text: string, index: number, startLine: number): number {
  let n = 0;
  for (let i = 0; i < index && i < text.length; i++) if (text.charCodeAt(i) === 10) n++;
  return startLine + n;
}
