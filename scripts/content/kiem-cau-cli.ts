import { fileURLToPath } from 'node:url';
import { formatError } from './build';
import { kiemCau } from './kiem-cau';
import { parseKiemCauArgs, type KiemCauArgs } from './kiem-cau-args';

const root = fileURLToPath(new URL('../../', import.meta.url));

async function main(): Promise<number> {
  let args: KiemCauArgs;
  try {
    // npm run đổi cwd về thư mục gốc repo; INIT_CWD là nơi người dùng gõ lệnh.
    args = parseKiemCauArgs(process.argv.slice(2), process.env.INIT_CWD ?? process.cwd(), root);
  } catch (e) {
    console.error(`✗ ${(e as Error).message}`);
    return 1;
  }
  const errors = await kiemCau(args);
  if (errors.length) {
    console.error(`✗ Câu có ${errors.length} lỗi:\n`);
    for (const e of errors) console.error(`  ${formatError(e)}`);
    return 1;
  }
  console.log('✓ Câu hợp lệ: qua đủ quy tắc nội dung và parse được mọi sơ đồ Mermaid (không ghi file nào)');
  return 0;
}

main().then((code) => {
  process.exitCode = code;
});
