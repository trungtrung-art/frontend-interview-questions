import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseQuestion } from './parse-question';
import type { ParsedQuestion, RuleContext } from './types';

export const FIXTURE_DIR = fileURLToPath(new URL('./fixtures/', import.meta.url));
export const VALID_FILE = 'cau-hoi/hieu-nang/mau-01.md';

/** Nội dung fixture hợp lệ (LF). Test làm hỏng nó bằng .replace(). */
export function validMd(): string {
  return readFileSync(new URL('./fixtures/hop-le.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
}

/** Parse một chuỗi markdown; ném lỗi nếu chính fixture sai cú pháp. */
export function parsed(md: string = validMd(), file: string = VALID_FILE): ParsedQuestion {
  const { question, errors } = parseQuestion(file, md);
  if (errors.length) throw new Error(`Fixture lỗi cú pháp: ${errors.map((e) => e.message).join('; ')}`);
  return question;
}

export function ctx(overrides: Partial<RuleContext> = {}): RuleContext {
  return {
    contentDir: FIXTURE_DIR,
    areas: [{ id: 'hieu-nang', vi: 'Hiệu năng', en: 'Performance', nhom: 'loi-frontend', tang: 'sau', 'thu-tu': 5 }],
    glossary: {
      INP: {
        'day-du': 'Interaction to Next Paint',
        vi: 'Độ trễ tương tác',
        en: 'Interaction latency',
        'phat-am': '/aɪ ɛn ˈpiː/',
      },
    },
    allIds: new Set(['mau-01', 'mau-02']),
    ...overrides,
  };
}
