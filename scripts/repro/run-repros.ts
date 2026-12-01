import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export interface ReproResult {
  id: string;
  ok: boolean;
  /** Mã thoát của tiến trình; null khi bị dừng vì quá giờ. */
  code: number | null;
  timedOut: boolean;
  ms: number;
  /** stdout + stderr của repro. */
  output: string;
}

/** Spec 4.3: các thư mục content/repro/<id>/ có run.mjs, sắp theo tên. Repro chạy tay (không có run.mjs) bị bỏ qua. */
export function findRepros(contentDir: string): string[] {
  const dir = join(contentDir, 'repro');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, 'run.mjs')))
    .map((d) => d.name)
    .sort();
}

/** Chạy `node run.mjs` trong thư mục của repro. Repro tự kiểm tra kết quả: mã thoát 0 là đạt. */
export function runRepro(contentDir: string, id: string, timeoutMs = 60_000): ReproResult {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['run.mjs'], {
    cwd: join(contentDir, 'repro', id),
    encoding: 'utf8',
    timeout: timeoutMs,
  });
  const timedOut = (r.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT';
  const output = [r.stdout, r.stderr, r.error && !timedOut ? r.error.message : '']
    .filter(Boolean)
    .join('')
    .trim();
  return { id, ok: r.status === 0 && !r.error, code: r.status, timedOut, ms: Date.now() - t0, output };
}

export function runAll(contentDir: string, timeoutMs?: number): ReproResult[] {
  return findRepros(contentDir).map((id) => runRepro(contentDir, id, timeoutMs));
}
