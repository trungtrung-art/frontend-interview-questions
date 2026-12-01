import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAll } from './run-repros';

const root = fileURLToPath(new URL('../../', import.meta.url));
const contentDir = resolve(root, process.argv[2] ?? 'content');

const results = runAll(contentDir);
if (results.length === 0) console.log('✓ Không có repro nào có run.mjs');
for (const r of results) {
  console.log(r.ok ? `✓ ${r.id} (${r.ms} ms)` : `✗ ${r.id}: ${r.timedOut ? 'quá giờ' : `thoát mã ${r.code}`} (${r.ms} ms)`);
  if (r.output) console.log(r.output.replace(/^/gm, '    '));
}
const failed = results.filter((r) => !r.ok).length;
if (results.length) console.log(failed ? `\n✗ ${failed}/${results.length} repro không đạt` : `\n✓ ${results.length} repro đạt`);
process.exitCode = failed ? 1 : 0;
