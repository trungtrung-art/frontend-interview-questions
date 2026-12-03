import { resolve } from 'node:path';

const USAGE = 'Cách dùng: npm run kiem-cau -- [--content <thư mục>] <file câu> [file thuật ngữ nháp...]';

export interface KiemCauArgs {
  contentDir: string;
  file: string;
  nhap: string[];
}

/** Đường dẫn file tính theo `cwd` (nơi người dùng gõ lệnh); `--content` tính theo `cwd`, mặc định là <root>/content. */
export function parseKiemCauArgs(argv: string[], cwd: string, rootDir: string): KiemCauArgs {
  let contentDir = resolve(rootDir, 'content');
  const files: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--content') {
      const v = argv[i + 1];
      if (v === undefined || v.startsWith('--')) throw new Error('Thiếu giá trị cho --content');
      contentDir = resolve(cwd, v);
      i++;
    } else if (argv[i].startsWith('--')) {
      throw new Error(`Tham số không hợp lệ: ${argv[i]}`);
    } else {
      files.push(resolve(cwd, argv[i]));
    }
  }
  if (files.length === 0) throw new Error(`Thiếu file câu. ${USAGE}`);
  return { contentDir, file: files[0], nhap: files.slice(1) };
}
