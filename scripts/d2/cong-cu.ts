import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMap, isScalar, isSeq, parse, parseDocument, type Document } from 'yaml';
import { listQuestionFiles } from '../content/build';
import { TrangThaiBanDoSchema } from '../content/schemas';

const TRANG_THAI: readonly string[] = TrangThaiBanDoSchema.options;

/**
 * Đổi `trang-thai` của các mục trong content/ban-do/<mang>.yaml. Trả về số mục đã đổi.
 * Không ghi lại cả tài liệu bằng `doc.toString()` (sẽ gấp chuỗi `>-`, đổi `[a, b]` thành `[ a, b ]`, đổi khoảng trắng
 * trước comment) mà chỉ thay đúng đoạn văn bản của giá trị cũ theo `range` của nút, nên phần còn lại giữ nguyên từng byte.
 */
export function doiTrangThai(contentDir: string, trangThai: string, mang: string, ids: string[]): number {
  if (!TRANG_THAI.includes(trangThai)) throw new Error(`trang-thai phải là một trong: ${TRANG_THAI.join(', ')}`);
  if (ids.length === 0) throw new Error('Thiếu id');
  const file = join(contentDir, 'ban-do', `${mang}.yaml`);
  if (!existsSync(file)) throw new Error(`Không có ban-do/${mang}.yaml`);
  const text = readFileSync(file, 'utf8');
  const doc: Document = parseDocument(text);
  if (doc.errors.length) throw new Error(`ban-do/${mang}.yaml không đọc được: ${doc.errors[0].message}`);
  if (!isSeq(doc.contents)) throw new Error(`ban-do/${mang}.yaml không phải danh sách`);
  const conLai = new Set(ids);
  const doan: [number, number][] = [];
  for (const item of doc.contents.items) {
    if (!isMap(item) || !conLai.delete(String(item.get('id')))) continue;
    const nut = item.get('trang-thai', true);
    if (!isScalar(nut) || !nut.range) throw new Error(`ban-do/${mang}.yaml: mục ${String(item.get('id'))} không có trang-thai dạng chuỗi, sửa tay`);
    doan.push([nut.range[0], nut.range[1]]);
  }
  if (conLai.size) throw new Error(`Không thấy trong ban-do/${mang}.yaml: ${[...conLai].join(', ')}`);
  let moi = text;
  for (const [dau, cuoi] of doan.sort((a, b) => b[0] - a[0])) moi = moi.slice(0, dau) + trangThai + moi.slice(cuoi);
  writeFileSync(file, moi);
  return doan.length;
}

const RE_LIEN_QUAN = /^lien-quan: \[(.*)\]$/m;

/**
 * Spec D2 mục 5: liên kết trong bản đồ được đưa vào câu khi cả hai câu đã viết.
 * Với mỗi cặp A → B trong `lien-quan` của bản đồ mà cả A và B đã có file câu, thêm B vào câu A và A vào câu B.
 * Chỉ sửa dòng `lien-quan: [...]` dạng một dòng trong frontmatter; dạng khác thì báo để sửa tay.
 */
export function lienQuanHaiChieu(contentDir: string): { daSua: string[]; suaTay: string[] } {
  const dirBanDo = join(contentDir, 'ban-do');
  const muc = existsSync(dirBanDo)
    ? readdirSync(dirBanDo)
        .filter((f) => f.endsWith('.yaml'))
        .flatMap((f) => (parse(readFileSync(join(dirBanDo, f), 'utf8')) ?? []) as { id: string; 'lien-quan'?: string[] }[])
    : [];
  const cau = new Map(listQuestionFiles(contentDir).map((f) => [f.slice(f.lastIndexOf('/') + 1, -'.md'.length), f]));

  const can = new Map<string, Set<string>>();
  const them = (a: string, b: string) => {
    if (!can.has(a)) can.set(a, new Set());
    can.get(a)!.add(b);
  };
  for (const m of muc) {
    for (const l of m['lien-quan'] ?? []) {
      if (l !== m.id && cau.has(m.id) && cau.has(l)) {
        them(m.id, l);
        them(l, m.id);
      }
    }
  }

  const daSua: string[] = [];
  const suaTay: string[] = [];
  for (const [id, ds] of [...can].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const file = cau.get(id)!;
    const path = join(contentDir, file);
    const text = readFileSync(path, 'utf8');
    const m = RE_LIEN_QUAN.exec(text);
    if (!m || m.index > text.indexOf('\n---', 3)) {
      suaTay.push(`${file}: thêm ${[...ds].sort().join(', ')}`);
      continue;
    }
    const cu = m[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    // So id đã bỏ dấu nháy (`["a", 'b']` là YAML hợp lệ) để không thêm trùng; giữ nguyên cách viết của id cũ khi ghi.
    const daCo = new Set(cu.map((s) => s.replace(/^(["'])(.*)\1$/, '$2')));
    const moi = [...ds].filter((x) => !daCo.has(x)).sort();
    if (moi.length === 0) continue;
    writeFileSync(path, text.replace(RE_LIEN_QUAN, `lien-quan: [${[...cu, ...moi].join(', ')}]`));
    daSua.push(`${file}: thêm ${moi.join(', ')}`);
  }
  return { daSua, suaTay };
}

const VO_HINH = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/gu;
/**
 * U+200D (ZWJ) là một phần hợp lệ của emoji ghép (gia đình, cờ cầu vồng): nối hai ký tự Extended_Pictographic, ký tự trước có thể
 * kèm U+FE0F hoặc dấu màu da U+1F3FB–1F3FF. Chỉ khi nằm giữa hai emoji như vậy thì không báo; ở chỗ khác ZWJ vẫn là ký tự vô hình lạc.
 */
const ZWJ_EMOJI_TRUOC = /\p{Extended_Pictographic}[\uFE0F\u{1F3FB}-\u{1F3FF}]?$/u;
const ZWJ_EMOJI_SAU = /^\p{Extended_Pictographic}/u;

/**
 * Quét content/ (trừ .nhap/): BOM, xuống dòng CRLF, dòng chưa chuẩn hóa NFC và ký tự vô hình.
 * Báo `file:dòng` (ký tự vô hình thêm `:cột`, đếm theo đơn vị UTF-16, từ 1).
 */
export function quetNfc(contentDir: string): { soFile: number; loi: string[] } {
  const loi: string[] = [];
  const files = (readdirSync(contentDir, { recursive: true }) as string[])
    .map((f) => f.split('\\').join('/'))
    .filter((f) => !f.startsWith('.nhap/') && /\.(md|ya?ml|mjs|cjs|js|jsx|ts|tsx|css|html|json|txt|svg)$/.test(f) && statSync(join(contentDir, f)).isFile())
    .sort();
  for (const f of files) {
    let text = readFileSync(join(contentDir, f), 'utf8');
    if (text.startsWith('\uFEFF')) {
      loi.push(`${f}: có BOM ở đầu file`);
      text = text.slice(1);
    }
    const dongs = text.split('\n');
    const crlf = dongs.flatMap((d, i) => (d.endsWith('\r') ? [i] : []));
    if (crlf.length) loi.push(`${f}:${crlf[0] + 1}: xuống dòng CRLF (${crlf.length} dòng)`);
    dongs.forEach((dong, i) => {
      if (dong !== dong.normalize('NFC')) loi.push(`${f}:${i + 1}: chưa chuẩn hóa NFC`);
      for (const m of dong.matchAll(VO_HINH)) {
        if (m[0] === '\u200D' && ZWJ_EMOJI_TRUOC.test(dong.slice(0, m.index)) && ZWJ_EMOJI_SAU.test(dong.slice(m.index + 1))) continue;
        loi.push(`${f}:${i + 1}:${m.index + 1}: ký tự vô hình U+${m[0].codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`);
      }
    });
  }
  return { soFile: files.length, loi };
}
