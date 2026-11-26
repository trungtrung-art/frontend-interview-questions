import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildContent, formatError } from './build';

const root = fileURLToPath(new URL('../../', import.meta.url));
const result = buildContent(join(root, 'content'), join(root, 'generated', 'data'));

if (!result.ok) {
  console.error(`✗ Nội dung có ${result.errors.length} lỗi:\n`);
  for (const e of result.errors) console.error(`  ${formatError(e)}`);
  process.exit(1);
}

const b = result.bundle!;
console.log(
  `✓ Nội dung hợp lệ: ${b.questions.length} câu hỏi, ${b.glossary.length} thuật ngữ, ${b.areas.length} mảng → generated/data/`,
);
