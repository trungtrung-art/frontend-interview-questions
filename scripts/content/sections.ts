import type { SectionKey } from '../../shared/content-types';
import { maskCode } from './prose';
import type { Lang } from './types';

export const SECTION_KEYS = [
  'tinh-huong',
  'cau-hoi',
  'so-do',
  'cach-xu-ly',
  'bay',
  'danh-doi',
  'dao-sau',
  'tra-loi-mau',
] as const satisfies readonly SectionKey[];

export const HEADINGS: Record<Lang, readonly string[]> = {
  vi: [
    'Tình huống',
    'Câu hỏi',
    'Sơ đồ',
    'Cách xử lý',
    'Bẫy: cách sửa hiển nhiên mà sai',
    'Đánh đổi',
    'Câu đào sâu',
    'Trả lời mẫu 60 giây',
  ],
  en: [
    'Scenario',
    'Question',
    'Diagram',
    'How to approach it',
    'Trap: the obvious fix that is wrong',
    'Trade-offs',
    'Follow-up questions',
    '60-second model answer',
  ],
};

export interface Heading {
  level: number;
  text: string;
  /** Vị trí ký tự đầu dòng heading. */
  index: number;
  /** Vị trí ngay sau heading (trước \n). */
  end: number;
}

/** Mọi heading markdown nằm ngoài code. */
export function findHeadings(md: string): Heading[] {
  return [...maskCode(md).matchAll(/^(#{1,6})[ \t]+(.+?)[ \t]*$/gm)].map((m) => ({
    level: m[1].length,
    text: m[2],
    index: m.index!,
    end: m.index! + m[0].length,
  }));
}

export function countMermaid(md: string): number {
  return (md.match(/^```mermaid[ \t]*$/gm) ?? []).length;
}
