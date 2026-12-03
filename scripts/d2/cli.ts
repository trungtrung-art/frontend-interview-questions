import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { doiTrangThai, lienQuanHaiChieu, quetNfc } from './cong-cu';
import { doiChieu, doiChieuVai, parseDoiChieuArgs } from './doi-chieu';
import { taiNguon } from './tai-nguon';

const root = fileURLToPath(new URL('../../', import.meta.url));
// D2_CONTENT_DIR chỉ để thử lệnh trên bản sao content/; mặc định là content/ của repo.
const contentDir = resolve(root, process.env.D2_CONTENT_DIR ?? 'content');
const USAGE = [
  'Cách dùng:',
  '  npm run d2 -- trang-thai <cho-viet|dang-viet|xong|bo> <mang> <id>...   đổi trang-thai trong content/ban-do/<mang>.yaml',
  '  npm run d2 -- lien-quan                                                thêm lien-quan hai chiều cho các cặp đã viết',
  '  npm run d2 -- quet-nfc                                                 quét NFC, BOM, CRLF và ký tự vô hình trong content/',
  '  npm run d2 -- doi-chieu <id> [--vong N] [--vai kiem|cham]             phán quyết đạt/trượt từ .nhap/kiem-<id>.json, cham-<id>.json và file câu (in một dòng JSON)',
  '                                                                         --vai: chỉ đọc và chỉ in phần của vai đó; --vong: báo cáo vòng khác là báo cáo cũ',
  '  npm run d2 -- tai-nguon <id>                                           tải url của bằng chứng nguon về content/.nhap/nguon/<id>/ để doi-chieu kiểm trichNguon',
].join('\n');

async function main(argv: string[]): Promise<number> {
  const [lenh, ...rest] = argv;
  if (lenh === 'tai-nguon' && rest.length === 1) {
    const kq = await taiNguon(contentDir, rest[0]);
    for (const [e, r] of Object.entries(kq)) console.log(r.ok ? `✓ ${e} ${r.url} (${r.kyTu} ký tự)` : `✗ ${e} ${r.url}: ${r.lyDo} (không kiểm được tự động)`);
    console.log(`✓ Đã ghi content/.nhap/nguon/${rest[0]}/ (${Object.values(kq).filter((r) => r.ok).length}/${Object.keys(kq).length} trang)`);
    return 0;
  }
  if (lenh === 'trang-thai') {
    const [trangThai, mang, ...ids] = rest;
    const n = doiTrangThai(contentDir, trangThai ?? '', mang ?? '', ids);
    console.log(`✓ ${n} mục → ${trangThai} trong content/ban-do/${mang}.yaml`);
    return 0;
  }
  if (lenh === 'lien-quan') {
    const { daSua, suaTay } = lienQuanHaiChieu(contentDir);
    for (const x of daSua) console.log(`+ ${x}`);
    for (const x of suaTay) console.log(`✗ sửa tay (không thấy dòng "lien-quan: [...]"): ${x}`);
    console.log(daSua.length ? `✓ Đã sửa lien-quan của ${daSua.length} câu` : '✓ lien-quan đã đủ hai chiều');
    return suaTay.length ? 1 : 0;
  }
  if (lenh === 'quet-nfc') {
    const { soFile, loi } = quetNfc(contentDir);
    for (const x of loi) console.log(`✗ ${x}`);
    console.log(loi.length ? `✗ ${loi.length} lỗi trong ${soFile} file` : `✓ ${soFile} file: NFC, LF, không BOM, không có ký tự vô hình`);
    return loi.length ? 1 : 0;
  }
  if (lenh === 'doi-chieu') {
    const { id, vai, vong } = parseDoiChieuArgs(rest);
    if (vai) {
      const kq = doiChieuVai(contentDir, id, vai, vong);
      console.log(JSON.stringify(kq));
      return kq.loi.length ? 1 : 0;
    }
    const kq = doiChieu(contentDir, id, vong);
    console.log(JSON.stringify(kq));
    return kq.loi.kiem.length + kq.loi.cham.length ? 1 : 0;
  }
  console.error(USAGE);
  return 1;
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (e: unknown) => {
    console.error(`✗ ${(e as Error).message}`);
    process.exitCode = 1;
  },
);
