import { lineAt } from '../prose';
import { countMermaid, findHeadings, HEADINGS } from '../sections';
import type { Lang, Rule, ValidationError } from '../types';

export const sectionsRule: Rule = (q) => {
  const errors: ValidationError[] = [];
  const counts: Partial<Record<Lang, number>> = {};

  for (const lang of ['vi', 'en'] as const) {
    const b = q.blocks[lang];
    if (!b) {
      errors.push({ file: q.file, rule: 'muc', message: `Thiếu khối :::${lang}` });
      continue;
    }
    const err = (message: string) => errors.push({ file: q.file, line: b.startLine, rule: 'muc', message });

    const hs = findHeadings(b.content);
    const h1 = hs.filter((h) => h.level === 1).length;
    if (h1 !== 1) err(`Khối ${lang} phải có đúng một tiêu đề # (đang có ${h1})`);

    for (const h of hs.filter((x) => x.level <= 2)) {
      if (/\{e\d+\}|\[\[[^[\]]+\]\]/.test(h.text)) {
        errors.push({
          file: q.file,
          line: lineAt(b.content, h.index, b.startLine),
          rule: 'muc',
          message: `Tiêu đề "${h.text}" không được chứa {eN} hoặc [[thuật ngữ]]`,
        });
      }
    }

    const h1Head = hs.find((h) => h.level === 1);
    const firstH2 = hs.find((h) => h.level === 2);
    const from = h1Head ? h1Head.end : 0;
    const stray = /\S/.exec(b.content.slice(from, firstH2 ? firstH2.index : b.content.length));
    if (stray) {
      errors.push({
        file: q.file,
        line: lineAt(b.content, from + stray.index, b.startLine),
        rule: 'muc',
        message: `Khối ${lang} có nội dung trước mục ## đầu tiên — nội dung này sẽ bị bỏ khi render`,
      });
    }

    const actual = hs.filter((h) => h.level === 2).map((h) => h.text);
    const expected = HEADINGS[lang];
    if (actual.join('\n') !== expected.join('\n')) {
      err(
        `Khối ${lang} phải có đúng ${expected.length} mục ## theo thứ tự: ${expected.join(' → ')}. ` +
          `Đang có: ${actual.join(' → ') || '(không có)'}`,
      );
    }

    counts[lang] = countMermaid(b.content);
    if (counts[lang] === 0) err(`Khối ${lang} chưa có sơ đồ mermaid nào`);
  }

  if (counts.vi !== undefined && counts.en !== undefined && counts.vi !== counts.en) {
    errors.push({ file: q.file, rule: 'muc', message: `Số sơ đồ lệch nhau: vi có ${counts.vi}, en có ${counts.en}` });
  }
  return errors;
};
