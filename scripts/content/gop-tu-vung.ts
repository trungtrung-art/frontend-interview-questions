import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMap, isScalar, parseDocument, YAMLMap, type Document, type Pair } from 'yaml';
import { loadCatalog } from './catalog';
import { GlossaryEntrySchema, type GlossaryEntry } from './schemas';
import { docTuVungNhap, truongKhac } from './tu-vung-nhap';
import type { ValidationError } from './types';

const RULE = 'gop-tu-vung';
const TEN_NHAP = /^tu-vung-([a-z0-9]+(?:-[a-z0-9]+)*)\.yaml$/;

export interface BanNhap {
  /** Tên file, ví dụ `tu-vung-react-07.yaml`. */
  ten: string;
  noiDung: string;
}

export interface KetQuaGop {
  ok: boolean;
  /** Nội dung mới của tu-vung.yaml; chỉ có khi ok. */
  text?: string;
  /** Thuật ngữ được thêm, theo thứ tự ghi vào file. */
  them: string[];
  /** Thuật ngữ bỏ qua vì đã có với nội dung giống hệt: `"<thuật ngữ>" (<file nháp>)`. */
  boQua: string[];
  errors: ValidationError[];
}

function so(a: string, b: string): number {
  return a.localeCompare(b, 'en');
}

/**
 * Gộp các file nháp vào nội dung tu-vung.yaml (thuần, không đọc ghi đĩa).
 *
 * Thứ tự: tu-vung.yaml đang chia nhóm theo câu hỏi, mỗi nhóm mở bằng comment `# --- <id> ---`.
 * Hàm giữ nguyên mọi thứ đã có, thêm mỗi file nháp thành một nhóm mới ở cuối (các nhóm theo thứ tự
 * tên file), và sắp thuật ngữ trong nhóm theo chữ cái. App tự sắp từ vựng khi build, nên thứ tự
 * trong file chỉ để người đọc diff.
 *
 * Trùng khóa: cùng khóa và nội dung giống hệt thì bỏ qua; khác nội dung, hoặc khóa chỉ khác hoa
 * thường, thì báo lỗi và không gộp gì cả.
 */
export function gopTuVungText(chinh: string, nhap: BanNhap[]): KetQuaGop {
  const errors: ValidationError[] = [];
  const them: string[] = [];
  const boQua: string[] = [];
  const fail = (): KetQuaGop => ({ ok: false, them: [], boQua, errors });

  // Kiểu Document (không phải Document.Parsed) để gán được một YAMLMap mới khi file rỗng.
  const doc: Document = parseDocument(chinh.replace(/\r\n/g, '\n'));
  if (doc.errors.length) {
    errors.push({ file: 'tu-vung.yaml', rule: RULE, message: `YAML không hợp lệ: ${doc.errors[0].message.split('\n')[0]}` });
    return fail();
  }
  if (doc.contents === null) doc.contents = new YAMLMap();
  if (!isMap(doc.contents)) {
    errors.push({ file: 'tu-vung.yaml', rule: RULE, message: 'tu-vung.yaml phải là bảng: thuật ngữ → định nghĩa' });
    return fail();
  }
  const map = doc.contents as YAMLMap;

  /** Thuật ngữ đã biết → định nghĩa và nơi có nó. */
  const daCo = new Map<string, { entry: GlossaryEntry; o: string }>();
  const js = (doc.toJS() ?? {}) as Record<string, unknown>;
  for (const [term, v] of Object.entries(js)) {
    const r = GlossaryEntrySchema.safeParse(v);
    if (r.success) daCo.set(term, { entry: r.data, o: 'tu-vung.yaml' });
  }
  const theoChuThuong = new Map([...daCo.keys()].map((t) => [t.toLowerCase(), t]));

  const nhom: { id: string; pairs: { term: string; pair: Pair }[] }[] = [];
  for (const { ten, noiDung } of [...nhap].sort((a, b) => so(a.ten, b.ten))) {
    const file = `.nhap/${ten}`;
    const m = TEN_NHAP.exec(ten);
    if (!m) {
      errors.push({ file, rule: RULE, message: 'Tên file nháp phải có dạng tu-vung-<id câu>.yaml' });
      continue;
    }
    const r = docTuVungNhap(noiDung, file);
    errors.push(...r.errors);
    const pairs: { term: string; pair: Pair }[] = [];
    for (const muc of r.muc) {
      const cu = daCo.get(muc.term);
      if (cu) {
        const khac = truongKhac(cu.entry, muc.entry);
        if (khac.length === 0) boQua.push(`"${muc.term}" (${ten})`);
        else {
          errors.push({
            file,
            line: muc.line,
            rule: RULE,
            message: `Thuật ngữ "${muc.term}" đã có ở ${cu.o} nhưng khác ${khac.map((f) => `${f}: "${cu.entry[f] ?? ''}" ≠ "${muc.entry[f] ?? ''}"`).join('; ')}`,
          });
        }
        continue;
      }
      const gan = theoChuThuong.get(muc.term.toLowerCase());
      if (gan) {
        errors.push({
          file,
          line: muc.line,
          rule: RULE,
          message: `Thuật ngữ "${muc.term}" chỉ khác hoa thường với "${gan}" (${daCo.get(gan)!.o}); chọn một tên`,
        });
        continue;
      }
      daCo.set(muc.term, { entry: muc.entry, o: file });
      theoChuThuong.set(muc.term.toLowerCase(), muc.term);
      pairs.push({ term: muc.term, pair: muc.pair });
    }
    if (pairs.length) nhom.push({ id: m[1], pairs: pairs.sort((a, b) => so(a.term, b.term)) });
  }
  if (errors.length) return fail();

  for (const { id, pairs } of nhom) {
    pairs.forEach(({ term, pair }, i) => {
      if (isMap(pair.value)) pair.value.flow = false;
      if (i === 0 && isScalar(pair.key)) {
        pair.key.spaceBefore = map.items.length > 0;
        pair.key.commentBefore = ` --- ${id} ---`;
      }
      map.items.push(pair);
      them.push(term);
    });
  }
  return { ok: true, text: doc.toString({ lineWidth: 0 }).normalize('NFC'), them, boQua, errors: [] };
}

export interface KetQuaGopFile extends KetQuaGop {
  /** File nháp đã xóa (chỉ khi gộp thành công). */
  daXoa: string[];
}

/**
 * Gộp `content/.nhap/tu-vung-*.yaml` (mọi `.yaml` trực tiếp trong `.nhap/`) vào `content/tu-vung.yaml`. Chỉ ghi khi không có lỗi, rồi đọc lại
 * bằng loadCatalog; đọc lại lỗi thì trả file cũ và không xóa gì. Thành công thì xóa các file nháp đã gộp.
 */
export function gopTuVung(contentDir: string): KetQuaGopFile {
  const dirNhap = join(contentDir, '.nhap');
  // Mọi file .yaml trong .nhap/ đều là thuật ngữ nháp; sai tên thì gopTuVungText báo lỗi thay vì bỏ qua im lặng.
  // File khác (kiem-*.json, cham-*.json, viet-*.md) và thư mục con (cho-quyet/) không liên quan.
  const ten = existsSync(dirNhap)
    ? readdirSync(dirNhap, { withFileTypes: true })
        .filter((f) => f.isFile() && f.name.endsWith('.yaml'))
        .map((f) => f.name)
    : [];
  if (ten.length === 0) return { ok: true, them: [], boQua: [], errors: [], daXoa: [] };

  const pathChinh = join(contentDir, 'tu-vung.yaml');
  const cu = existsSync(pathChinh) ? readFileSync(pathChinh, 'utf8') : '';
  const kq = gopTuVungText(
    cu,
    ten.map((t) => ({ ten: t, noiDung: readFileSync(join(dirNhap, t), 'utf8') })),
  );
  if (!kq.ok) return { ...kq, daXoa: [] };

  writeFileSync(pathChinh, kq.text!);
  const kiemLai = loadCatalog(contentDir).errors.filter((e) => e.file === 'tu-vung.yaml');
  if (kiemLai.length) {
    writeFileSync(pathChinh, cu);
    return { ...kq, ok: false, text: undefined, errors: kiemLai, daXoa: [] };
  }
  for (const t of ten) rmSync(join(dirNhap, t));
  return { ...kq, daXoa: ten.sort((a, b) => so(a, b)) };
}
