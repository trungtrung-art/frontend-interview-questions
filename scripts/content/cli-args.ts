import { join, resolve } from 'node:path';

export interface CliArgs {
  contentDir: string;
  outDir: string;
  onTapDir: string;
}

/**
 * Đọc `--content <dir>`, `--out <dir>` và `--on-tap <dir>` (tương đối so với root).
 * Mặc định: content/, generated/data/ và on-tap/.
 */
export function parseCliArgs(argv: string[], root: string): CliArgs {
  let content = 'content';
  let out = join('generated', 'data');
  let onTap = 'on-tap';
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (!['--content', '--out', '--on-tap'].includes(flag)) throw new Error(`Tham số không hợp lệ: ${flag}`);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`Thiếu giá trị cho ${flag}`);
    if (flag === '--content') content = value;
    else if (flag === '--on-tap') onTap = value;
    else out = value;
    i++;
  }
  return { contentDir: resolve(root, content), outDir: resolve(root, out), onTapDir: resolve(root, onTap) };
}
