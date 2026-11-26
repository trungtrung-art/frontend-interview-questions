import { parse as parseYaml } from 'yaml';
import type { BlockName, ParsedQuestion, ValidationError } from './types';

const OPEN = /^:::(vi|en|bang-chung)\s*$/;
const CLOSE = /^:::\s*$/;
const FENCE_OPEN = /^[ \t]*(`{3,}|~{3,})/;

export function parseQuestion(
  file: string,
  input: string,
): { question: ParsedQuestion; errors: ValidationError[] } {
  const raw = input.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').normalize('NFC');
  const lines = raw.split('\n');
  const errors: ValidationError[] = [];
  const err = (line: number, message: string) => errors.push({ file, line, rule: 'cu-phap', message });

  let frontmatter: Record<string, unknown> = {};
  let i = 0;
  if (lines[0].trimEnd() === '---') {
    const end = lines.findIndex((l, idx) => idx > 0 && l.trimEnd() === '---');
    if (end === -1) {
      err(1, 'Frontmatter mở bằng --- nhưng không có --- đóng');
      i = lines.length;
    } else {
      try {
        const data: unknown = parseYaml(lines.slice(1, end).join('\n'));
        if (data && typeof data === 'object' && !Array.isArray(data)) frontmatter = data as Record<string, unknown>;
      } catch (e) {
        err(2, `Frontmatter không phải YAML hợp lệ: ${(e as Error).message}`);
      }
      i = end + 1;
    }
  } else {
    err(1, 'Thiếu frontmatter (dòng đầu phải là ---)');
  }

  const blocks: ParsedQuestion['blocks'] = {};
  let current: { name: BlockName; openLine: number; buf: string[] } | null = null;
  let fence = '';

  for (; i < lines.length; i++) {
    const line = lines[i];
    const lineNo = i + 1;
    if (current) {
      if (fence) {
        const c = fence[0] === '`' ? '`' : '~';
        if (new RegExp(`^[ \\t]*${c}{${fence.length},}[ \\t]*$`).test(line)) fence = '';
      } else {
        const f = FENCE_OPEN.exec(line);
        if (f) fence = f[1];
      }
      const open = fence ? null : OPEN.exec(line);
      if (open) {
        err(
          lineNo,
          `Khối :::${current.name} (mở ở dòng ${current.openLine}) chưa đóng bằng ::: trước khi mở :::${open[1]}`,
        );
        blocks[current.name] = { content: current.buf.join('\n'), startLine: current.openLine + 1 };
        const name = open[1] as BlockName;
        if (blocks[name]) err(lineNo, `Khối :::${name} xuất hiện hai lần`);
        current = { name, openLine: lineNo, buf: [] };
      } else if (!fence && CLOSE.test(line)) {
        blocks[current.name] = { content: current.buf.join('\n'), startLine: current.openLine + 1 };
        current = null;
      } else {
        current.buf.push(line);
      }
      continue;
    }
    const m = OPEN.exec(line);
    if (m) {
      const name = m[1] as BlockName;
      if (blocks[name]) err(lineNo, `Khối :::${name} xuất hiện hai lần`);
      current = { name, openLine: lineNo, buf: [] };
      fence = '';
    } else if (line.trim() !== '') {
      err(lineNo, 'Nội dung nằm ngoài khối :::vi, :::en, :::bang-chung');
    }
  }
  if (current) err(current.openLine, `Khối :::${current.name} không được đóng bằng :::`);

  return { question: { file, raw, frontmatter, blocks }, errors };
}
