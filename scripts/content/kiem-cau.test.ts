import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { formatError } from './build';
import { kiemCau } from './kiem-cau';
import { parseKiemCauArgs } from './kiem-cau-args';
import { validMd } from './test-helpers';

const MANG = '- { id: hieu-nang, vi: Hiệu năng, en: Performance, nhom: loi-frontend, tang: sau, thu-tu: 5 }\n';
const TU_VUNG = 'INP:\n  vi: Độ trễ tương tác\n  en: Interaction latency\n  phat-am: /aɪ ɛn ˈpiː/\n';
const BAN_DO = readFileSync(new URL('./fixtures/ban-do/hieu-nang.yaml', import.meta.url), 'utf8');
const NHAP_OK = 'Stale closure:\n  vi: Closure giữ giá trị cũ\n  en: A closure holding an old value\n  phat-am: /steɪl ˈkloʊʒər/\n';
const FILE = 'cau-hoi/hieu-nang/mau-01.md';
const MERMAID_TIMEOUT = 60_000;

/** Thư mục content tạm: câu mau-01 (lien-quan: [mau-02], mau-02 chỉ có trong bản đồ), thêm file tùy ý. */
function content(md: string = validMd(), extra: Record<string, string> = { 'ban-do/hieu-nang.yaml': BAN_DO }): string {
  const dir = mkdtempSync(join(tmpdir(), 'kiem-cau-'));
  const files: Record<string, string> = { 'mang.yaml': MANG, 'tu-vung.yaml': TU_VUNG, [FILE]: md, ...extra };
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(join(dir, f, '..'), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
  return dir;
}

async function run(dir: string, nhap: string[] = [], file = FILE): Promise<string[]> {
  return (await kiemCau({ contentDir: dir, file: join(dir, file), nhap: nhap.map((f) => join(dir, f)) })).map(formatError);
}

/** Mọi file trong thư mục (đường dẫn + mtime), để chứng minh lệnh không ghi gì. */
function snapshot(dir: string): string[] {
  return (readdirSync(dir, { recursive: true }) as string[]).map((f) => `${f}@${statSync(join(dir, f)).mtimeMs}`).sort();
}

describe('kiemCau', () => {
  it('câu hợp lệ, lien-quan trỏ tới id chỉ có trong bản đồ', { timeout: MERMAID_TIMEOUT }, async () => {
    expect(await run(content())).toEqual([]);
  });

  it('không có bản đồ thì lien-quan tới mau-02 là lỗi (như build)', { timeout: MERMAID_TIMEOUT }, async () => {
    expect(await run(content(validMd(), {}))).toEqual([
      'cau-hoi/hieu-nang/mau-01.md:1 [lien-quan] lien-quan trỏ tới "mau-02" nhưng không có câu nào mang id này',
    ]);
  });

  it('lien-quan tới câu đã viết là hợp lệ', { timeout: MERMAID_TIMEOUT }, async () => {
    const md2 = validMd().replace('id: mau-01', 'id: mau-02').replace('lien-quan: [mau-02]', 'lien-quan: []');
    expect(await run(content(validMd(), { 'cau-hoi/hieu-nang/mau-02.md': md2 }))).toEqual([]);
  });

  it('chạy các quy tắc của build: số liệu thiếu {eN}', { timeout: MERMAID_TIMEOUT }, async () => {
    expect(await run(content(validMd().replace('là 480ms {e1}.', 'là 480ms.')))).toContain(
      'cau-hoi/hieu-nang/mau-01.md:13 [so-lieu] Con số "480ms" cần nhãn bằng chứng {eN} trong cùng câu (đặt trước dấu chấm)',
    );
  });

  it('thuật ngữ chưa có: lỗi; có trong file nháp: qua', { timeout: MERMAID_TIMEOUT }, async () => {
    const md = validMd().replace('Bạn làm gì?', 'Bạn sửa [[Stale closure]] thế nào?');
    const dir = content(md, { 'ban-do/hieu-nang.yaml': BAN_DO, '.nhap/tu-vung-mau-01.yaml': NHAP_OK });
    expect(await run(dir)).toEqual([
      'cau-hoi/hieu-nang/mau-01.md:15 [thuat-ngu] Thuật ngữ [[Stale closure]] chưa có trong tu-vung.yaml',
    ]);
    expect(await run(dir, ['.nhap/tu-vung-mau-01.yaml'])).toEqual([]);
  });

  it('file nháp sai schema, hoặc trùng thuật ngữ có sẵn nhưng khác nội dung', { timeout: MERMAID_TIMEOUT }, async () => {
    const nhap = 'INP:\n  vi: Định nghĩa khác\n  en: Interaction latency\n  phat-am: /aɪ ɛn ˈpiː/\nX:\n  vi: x\n  en: x\n';
    const dir = content(validMd(), { 'ban-do/hieu-nang.yaml': BAN_DO, '.nhap/tu-vung-mau-01.yaml': nhap });
    const errors = await run(dir, ['.nhap/tu-vung-mau-01.yaml']);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatch(/^\.nhap\/tu-vung-mau-01\.yaml:5 \[tu-vung-nhap\] Thuật ngữ "X": phat-am: /);
    expect(errors[1]).toBe(
      '.nhap/tu-vung-mau-01.yaml:1 [tu-vung-nhap] Thuật ngữ "INP" đã có ở tu-vung.yaml nhưng khác vi: "Độ trễ tương tác" ≠ "Định nghĩa khác"; dùng thuật ngữ đã có, bỏ khỏi file nháp',
    );
  });

  it('file nháp trùng y hệt thuật ngữ có sẵn thì không lỗi', { timeout: MERMAID_TIMEOUT }, async () => {
    const dir = content(validMd(), { 'ban-do/hieu-nang.yaml': BAN_DO, '.nhap/tu-vung-mau-01.yaml': TU_VUNG });
    expect(await run(dir, ['.nhap/tu-vung-mau-01.yaml'])).toEqual([]);
  });

  it('thuật ngữ nháp chỉ khác hoa thường với thuật ngữ có sẵn là lỗi', { timeout: MERMAID_TIMEOUT }, async () => {
    const nhap = 'inp:\n  vi: Độ trễ tương tác\n  en: Interaction latency\n  phat-am: /aɪ ɛn ˈpiː/\n';
    const dir = content(validMd(), { 'ban-do/hieu-nang.yaml': BAN_DO, '.nhap/tu-vung-mau-01.yaml': nhap });
    expect(await run(dir, ['.nhap/tu-vung-mau-01.yaml'])).toEqual([
      '.nhap/tu-vung-mau-01.yaml:1 [tu-vung-nhap] Thuật ngữ "inp" chỉ khác hoa thường với "INP" (tu-vung.yaml); chọn một tên',
    ]);
  });

  it('id của câu có trong bản đồ của mảng khác là lỗi', { timeout: MERMAID_TIMEOUT }, async () => {
    const mang = `${MANG}- { id: backend, vi: Backend, en: Backend, nhom: loi-frontend, tang: sau, thu-tu: 6 }\n`;
    const dir = content(validMd(), { 'mang.yaml': mang, 'ban-do/backend.yaml': BAN_DO });
    expect(await run(dir)).toEqual([
      'ban-do/backend.yaml:2 [ban-do] id "mau-01" trùng câu đã có cau-hoi/hieu-nang/mau-01.md thuộc mảng hieu-nang; đặt id khác',
    ]);
  });

  it('id trùng với một file câu khác', { timeout: MERMAID_TIMEOUT }, async () => {
    const dir = content(validMd(), { 'ban-do/hieu-nang.yaml': BAN_DO, 'cau-hoi/hieu-nang/khac.md': validMd() });
    expect(await run(dir)).toContain('cau-hoi/hieu-nang/mau-01.md:1 [id-trung] id "mau-01" đã dùng ở cau-hoi/hieu-nang/khac.md');
  });

  it('sơ đồ Mermaid sai cú pháp: báo dòng mở fence', { timeout: MERMAID_TIMEOUT }, async () => {
    const errors = await run(content(validMd().replace('  A --> B', '  A --> B(x(y')));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^cau-hoi\/hieu-nang\/mau-01\.md:17 \[mermaid\] Sơ đồ \(vi\) không parse được: Parse error on line 2/);
  });

  it('nhãn có ngoặc kép và ngoặc tròn parse được (cần DOM jsdom)', { timeout: MERMAID_TIMEOUT }, async () => {
    const md = validMd().replaceAll('  A --> B', '  A["useDeferredValue(query)"] --> B');
    expect(await run(content(md))).toEqual([]);
  });

  it('cú pháp khối sai thì dừng sau lỗi cu-phap', { timeout: MERMAID_TIMEOUT }, async () => {
    const errors = await run(content(validMd().replace(':::en', ':::fr')));
    expect(errors[0]).toBe('cau-hoi/hieu-nang/mau-01.md:33 [cu-phap] Nội dung nằm ngoài khối :::vi, :::en, :::bang-chung');
    expect(errors.every((e) => e.includes('[cu-phap]'))).toBe(true);
  });

  it('file ngoài cau-hoi/ hoặc không tồn tại', async () => {
    const dir = content();
    expect(await run(dir, [], 'tu-vung.yaml')).toEqual(['tu-vung.yaml [kiem-cau] File câu phải nằm ở content/cau-hoi/<mang>/<id>.md']);
    expect(await run(dir, [], 'cau-hoi/hieu-nang/khong-co.md')).toEqual([
      'cau-hoi/hieu-nang/khong-co.md [kiem-cau] Không tìm thấy file câu',
    ]);
  });

  it('không ghi file nào (kể cả generated/)', { timeout: MERMAID_TIMEOUT }, async () => {
    const dir = content(validMd().replace('là 480ms {e1}.', 'là 480ms.'));
    const truoc = snapshot(dir);
    await run(dir);
    expect(snapshot(dir)).toEqual(truoc);
  });
});

describe('parseKiemCauArgs', () => {
  const root = resolve('/repo');
  const cwd = resolve('/repo/sub');

  it('file câu và file nháp tính theo cwd, content mặc định là <root>/content', () => {
    expect(parseKiemCauArgs(['a.md', 'b.yaml', 'c.yaml'], cwd, root)).toEqual({
      contentDir: resolve(root, 'content'),
      file: resolve(cwd, 'a.md'),
      nhap: [resolve(cwd, 'b.yaml'), resolve(cwd, 'c.yaml')],
    });
  });

  it('--content tính theo cwd', () => {
    expect(parseKiemCauArgs(['--content', 'x', 'a.md'], cwd, root).contentDir).toBe(resolve(cwd, 'x'));
  });

  it('thiếu file câu, thiếu giá trị, tham số lạ', () => {
    expect(() => parseKiemCauArgs([], cwd, root)).toThrow('Thiếu file câu.');
    expect(() => parseKiemCauArgs(['--content'], cwd, root)).toThrow('Thiếu giá trị cho --content');
    expect(() => parseKiemCauArgs(['--x', 'a.md'], cwd, root)).toThrow('Tham số không hợp lệ: --x');
  });
});

describe('kiem-cau-cli', () => {
  const cli = fileURLToPath(new URL('./kiem-cau-cli.ts', import.meta.url));
  const chay = (dir: string) =>
    spawnSync(process.execPath, ['--import', 'tsx', cli, '--content', dir, join(dir, FILE)], {
      encoding: 'utf8',
      env: { ...process.env, INIT_CWD: dir },
    });

  it('hợp lệ thì thoát 0, có lỗi thì thoát 1 và in file:dòng', { timeout: MERMAID_TIMEOUT }, () => {
    const ok = chay(content());
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain('✓ Câu hợp lệ');

    const hong = chay(content(validMd().replace('là 480ms {e1}.', 'là 480ms.')));
    expect(hong.status).toBe(1);
    expect(hong.stderr).toContain('cau-hoi/hieu-nang/mau-01.md:13 [so-lieu]');
  });
});
