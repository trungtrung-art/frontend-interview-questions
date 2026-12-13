import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildContent, formatError } from './build';
import { parseCliArgs, type CliArgs } from './cli-args';

const root = fileURLToPath(new URL('../../', import.meta.url));

function main(): number {
  let args: CliArgs;
  try {
    args = parseCliArgs(process.argv.slice(2), root);
  } catch (e) {
    console.error(`✗ ${(e as Error).message}`);
    return 1;
  }

  const result = buildContent(args.contentDir, args.outDir, { onTapDir: args.onTapDir });
  if (!result.ok) {
    console.error(`✗ Nội dung có ${result.errors.length} lỗi:\n`);
    for (const e of result.errors) console.error(`  ${formatError(e)}`);
    return 1;
  }

  const b = result.bundle!;
  const out = relative(root, args.outDir).replace(/\\/g, '/');
  const banDo = result.soMucBanDo ? `, ${result.soMucBanDo} mục bản đồ (không đưa vào app)` : '';
  console.log(
    `✓ Nội dung hợp lệ: ${b.questions.length} câu hỏi, ${b.glossary.length} thuật ngữ, ${b.areas.length} mảng, ${b.onTap.length} trang ôn${banDo} → ${out}/`,
  );
  return 0;
}

process.exitCode = main();
