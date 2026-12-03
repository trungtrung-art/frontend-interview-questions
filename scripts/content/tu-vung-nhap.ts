import { isMap, isScalar, LineCounter, parseDocument, type Document, type Pair } from 'yaml';
import { formatIssues, GlossaryEntrySchema, type GlossaryEntry } from './schemas';
import type { ValidationError } from './types';

export const RULE_NHAP = 'tu-vung-nhap';

export interface MucNhap {
  term: string;
  entry: GlossaryEntry;
  line: number;
  /** Nút YAML gốc, để gộp mà giữ nguyên kiểu chuỗi (có ngoặc hay không) của người viết. */
  pair: Pair;
}

/**
 * Đọc một file thuật ngữ nháp (`content/.nhap/tu-vung-<id>.yaml`): bảng thuật ngữ → định nghĩa,
 * cùng schema với tu-vung.yaml. File rỗng là hợp lệ (không có thuật ngữ mới).
 * `file` chỉ dùng để ghi vào thông báo lỗi.
 */
export function docTuVungNhap(text: string, file: string): { muc: MucNhap[]; errors: ValidationError[]; doc: Document } {
  const lc = new LineCounter();
  const doc = parseDocument(text.replace(/\r\n/g, '\n'), { lineCounter: lc });
  const muc: MucNhap[] = [];
  const errors: ValidationError[] = [];
  const err = (line: number | undefined, message: string) => errors.push({ file, line, rule: RULE_NHAP, message });

  if (doc.errors.length) {
    for (const e of doc.errors) err(e.linePos?.[0].line, `YAML không hợp lệ: ${e.message.split('\n')[0]}`);
    return { muc, errors, doc };
  }
  if (doc.contents === null) return { muc, errors, doc };
  if (!isMap(doc.contents)) {
    err(1, 'File thuật ngữ nháp phải là bảng: thuật ngữ → định nghĩa');
    return { muc, errors, doc };
  }

  const js = doc.toJS() as Record<string, unknown>;
  for (const pair of doc.contents.items) {
    const offset = (pair.key as { range?: [number, number, number] } | null)?.range?.[0] ?? 0;
    const line = lc.linePos(offset).line;
    if (!isScalar(pair.key) || typeof pair.key.value !== 'string' || pair.key.value.trim() === '') {
      err(line, 'Tên thuật ngữ phải là chuỗi khác rỗng');
      continue;
    }
    const term = pair.key.value;
    const r = GlossaryEntrySchema.safeParse(js[term]);
    if (!r.success) err(line, `Thuật ngữ "${term}": ${formatIssues(r.error)}`);
    else muc.push({ term, entry: r.data, line, pair });
  }
  return { muc, errors, doc };
}

const FIELDS = ['day-du', 'vi', 'en', 'phat-am', 'vi-du'] as const;
export type TruongTuVung = (typeof FIELDS)[number];

/** Các trường khác nhau giữa hai định nghĩa (so sau khi chuẩn hóa NFC). Rỗng nghĩa là giống hệt. */
export function truongKhac(a: GlossaryEntry, b: GlossaryEntry): TruongTuVung[] {
  return FIELDS.filter((f) => (a[f] ?? '').normalize('NFC') !== (b[f] ?? '').normalize('NFC'));
}
