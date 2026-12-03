import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isSeq, LineCounter, parseDocument } from 'yaml';
import { BanDoEntrySchema, formatIssues, type Area, type BanDoEntry } from './schemas';
import type { ValidationError } from './types';

const RULE = 'ban-do';

export interface BanDoMuc extends BanDoEntry {
  /** Suy từ tên file: ban-do/<mang>.yaml. */
  mang: string;
  /** Đường dẫn tương đối so với content/, dạng posix. */
  file: string;
  /** Dòng của mục (dấu `-`) trong file. */
  line: number;
}

/** Câu hỏi đã có: id → mảng và file. */
export type CauDaCo = Map<string, { mang: string; file: string }>;

export interface BanDo {
  /** Các mục qua schema. */
  muc: BanDoMuc[];
  /** id của mọi mục, kể cả mục sai schema, để lỗi của một mục không kéo theo lỗi lien-quan ở mục khác. */
  ids: Set<string>;
  errors: ValidationError[];
}

/**
 * Đọc mọi content/ban-do/*.yaml, kiểm schema từng mục và kiểm mảng (tên file) có trong mang.yaml.
 * Không có thư mục ban-do/ thì không có mục nào và không có lỗi.
 */
export function loadBanDo(contentDir: string, areas: Area[]): BanDo {
  const muc: BanDoMuc[] = [];
  const ids = new Set<string>();
  const errors: ValidationError[] = [];
  const dir = join(contentDir, 'ban-do');
  if (!existsSync(dir)) return { muc, ids, errors };

  const names = readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => d.name)
    .sort();
  // Không bỏ qua im lặng file đặt sai tên (vd. react.yml): người viết tưởng bản đồ đã được kiểm.
  for (const name of names.filter((f) => !f.endsWith('.yaml'))) {
    errors.push({ file: `ban-do/${name}`, line: 1, rule: RULE, message: 'bản đồ phải đặt tên <mang>.yaml' });
  }
  const files = names.filter((f) => f.endsWith('.yaml'));
  for (const name of files) {
    const file = `ban-do/${name}`;
    const mang = name.slice(0, -'.yaml'.length);
    if (!areas.some((a) => a.id === mang)) {
      errors.push({ file, line: 1, rule: RULE, message: `mang "${mang}" (suy từ tên file) không có trong mang.yaml` });
    }

    const lc = new LineCounter();
    const doc = parseDocument(readFileSync(join(dir, name), 'utf8').replace(/\r\n/g, '\n'), { lineCounter: lc });
    if (doc.errors.length) {
      const e = doc.errors[0];
      errors.push({ file, line: e.linePos?.[0].line, rule: RULE, message: `YAML không hợp lệ: ${e.message.split('\n')[0]}` });
      continue;
    }
    if (!isSeq(doc.contents)) {
      errors.push({ file, line: 1, rule: RULE, message: 'Bản đồ phải là một danh sách mục' });
      continue;
    }
    const data = doc.toJS() as unknown[];
    for (const x of data) {
      const id = (x as { id?: unknown } | null)?.id;
      if (typeof id === 'string') ids.add(id);
    }
    doc.contents.items.forEach((node, i) => {
      const offset = (node as { range?: [number, number, number] }).range?.[0] ?? 0;
      const line = lc.linePos(offset).line;
      const r = BanDoEntrySchema.safeParse(data[i]);
      if (!r.success) {
        errors.push({ file, line, rule: RULE, message: `Mục thứ ${i + 1}: ${formatIssues(r.error)}` });
      } else {
        muc.push({ ...r.data, mang, file, line });
      }
    });
  }
  return { muc, ids, errors };
}

/**
 * Kiểm quan hệ giữa các mục và với câu đã có:
 * - id duy nhất trong và giữa các bản đồ;
 * - id trùng câu đã có chỉ khi câu đó được viết từ chính mục này: cùng mảng và trang-thai là xong;
 * - trang-thai xong thì câu phải tồn tại;
 * - lien-quan trỏ tới id trong bản đồ hoặc câu đã có, không trỏ về chính mục.
 */
export function kiemBanDo({ muc, ids }: Pick<BanDo, 'muc' | 'ids'>, cauDaCo: CauDaCo): ValidationError[] {
  const errors: ValidationError[] = [];
  const err = (m: BanDoMuc, message: string) => errors.push({ file: m.file, line: m.line, rule: RULE, message });

  const seen = new Map<string, BanDoMuc>();
  for (const m of muc) {
    const prev = seen.get(m.id);
    if (prev) err(m, `id "${m.id}" đã dùng ở ${prev.file}:${prev.line}`);
    else seen.set(m.id, m);
  }

  for (const m of muc) {
    const cau = cauDaCo.get(m.id);
    if (cau && cau.mang !== m.mang) {
      err(m, `id "${m.id}" trùng câu đã có ${cau.file} thuộc mảng ${cau.mang}; đặt id khác`);
    } else if (cau && m['trang-thai'] !== 'xong') {
      err(m, `đã có câu ${cau.file} nên trang-thai phải là xong (đang là ${m['trang-thai']})`);
    } else if (!cau && m['trang-thai'] === 'xong') {
      err(m, `trang-thai là xong nhưng chưa có cau-hoi/${m.mang}/${m.id}.md`);
    }

    for (const x of m['lien-quan']) {
      if (x === m.id) err(m, 'lien-quan không được trỏ về chính mục này');
      else if (!ids.has(x) && !cauDaCo.has(x)) err(m, `lien-quan trỏ tới "${x}" nhưng không có trong bản đồ hay câu đã có`);
    }
  }
  return errors;
}
