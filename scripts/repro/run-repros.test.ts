import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findRepros, runAll, runRepro } from './run-repros';

let dir: string;

function repro(id: string, runMjs?: string) {
  mkdirSync(join(dir, 'repro', id), { recursive: true });
  writeFileSync(join(dir, 'repro', id, 'README.md'), '# x\n');
  if (runMjs !== undefined) writeFileSync(join(dir, 'repro', id, 'run.mjs'), runMjs);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'repro-test-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('findRepros', () => {
  it('chỉ lấy thư mục có run.mjs, sắp theo tên', () => {
    repro('b-02', 'process.exit(0)');
    repro('a-01', 'process.exit(0)');
    repro('chay-tay'); // repro cần trình duyệt: không có run.mjs
    writeFileSync(join(dir, 'repro', 'run.mjs'), ''); // file lạc ở cấp repro/ không tính
    expect(findRepros(dir)).toEqual(['a-01', 'b-02']);
  });

  it('không có thư mục repro/ → danh sách rỗng', () => {
    expect(findRepros(dir)).toEqual([]);
  });
});

describe('runRepro', () => {
  it('mã thoát 0 → đạt, giữ stdout, chạy trong thư mục của repro', () => {
    repro('ok', "import { basename } from 'node:path'; console.log('cwd=' + basename(process.cwd()));");
    const r = runRepro(dir, 'ok');
    expect(r).toMatchObject({ id: 'ok', ok: true, code: 0, timedOut: false });
    expect(r.output).toBe('cwd=ok');
  });

  it('mã thoát khác 0 → không đạt, giữ thông báo lỗi ở stderr', () => {
    repro('hong', "console.error('✗ server vẫn sinh token'); process.exit(1);");
    const r = runRepro(dir, 'hong');
    expect(r).toMatchObject({ ok: false, code: 1, timedOut: false });
    expect(r.output).toContain('✗ server vẫn sinh token');
  });

  it('chạy quá giờ → bị dừng, không đạt', () => {
    repro('treo', 'setInterval(() => {}, 1000);');
    const r = runRepro(dir, 'treo', 1000);
    expect(r).toMatchObject({ ok: false, code: null, timedOut: true });
  });
});

describe('runAll', () => {
  it('chạy mọi repro, kể cả khi có repro hỏng ở giữa', () => {
    repro('a', 'process.exit(0)');
    repro('b', 'process.exit(2)');
    repro('c', 'process.exit(0)');
    expect(runAll(dir).map((r) => [r.id, r.ok])).toEqual([
      ['a', true],
      ['b', false],
      ['c', true],
    ]);
  });
});
