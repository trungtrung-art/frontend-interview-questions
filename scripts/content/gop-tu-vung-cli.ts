import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatError } from './build';
import { gopTuVung } from './gop-tu-vung';

/**
 * Đường dẫn tính theo thư mục gốc repo (không theo thư mục hiện tại như kiem-cau): `npm run` luôn chạy ở gốc repo,
 * nên `npm run gop-tu-vung -- content` và lệnh không tham số là một. Đường dẫn tuyệt đối thì dùng nguyên.
 */
const USAGE = 'Cách dùng: npm run gop-tu-vung -- [thư mục content, tính theo gốc repo; mặc định content]';

const root = fileURLToPath(new URL('../../', import.meta.url));
const arg = process.argv[2];
if (arg === '-h' || arg === '--help' || process.argv.length > 3) {
  console.log(USAGE);
  process.exit(arg === '-h' || arg === '--help' ? 0 : 1);
}
const contentDir = resolve(root, arg ?? 'content');

const kq = gopTuVung(contentDir);
if (!kq.ok) {
  console.error(`✗ Không gộp được (${kq.errors.length} lỗi). tu-vung.yaml và các file nháp giữ nguyên:\n`);
  for (const e of kq.errors) console.error(`  ${formatError(e)}`);
  process.exitCode = 1;
} else if (kq.daXoa.length === 0) {
  console.log('✓ Không có file nháp nào trong content/.nhap/');
} else {
  console.log(`✓ Đã thêm ${kq.them.length} thuật ngữ từ ${kq.daXoa.length} file nháp: ${kq.them.join(', ') || '(không có)'}`);
  if (kq.boQua.length) console.log(`  Bỏ qua vì đã có y hệt: ${kq.boQua.join(', ')}`);
  console.log(`  Đã xóa: ${kq.daXoa.map((f) => `.nhap/${f}`).join(', ')}`);
}
