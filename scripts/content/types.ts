import type { Area, Evidence, Glossary } from './schemas';

export type Lang = 'vi' | 'en';
export type BlockName = Lang | 'bang-chung';

export interface ValidationError {
  /** Đường dẫn tương đối so với content/, dạng posix. */
  file: string;
  line?: number;
  /** Tên quy tắc, ví dụ 'so-lieu'. */
  rule: string;
  message: string;
}

export interface Block {
  content: string;
  /** Số dòng (tính từ 1, trong file gốc) của dòng đầu tiên trong content. */
  startLine: number;
}

export interface ParsedQuestion {
  file: string;
  /** Nội dung file, đã đổi CRLF thành LF. */
  raw: string;
  frontmatter: Record<string, unknown>;
  blocks: Partial<Record<BlockName, Block>>;
}

export interface RuleContext {
  /** Đường dẫn tuyệt đối tới thư mục content/. */
  contentDir: string;
  areas: Area[];
  glossary: Glossary;
  allIds: Set<string>;
}

export type Rule = (q: ParsedQuestion, ctx: RuleContext) => ValidationError[];

export type { Area, Evidence, Glossary };
