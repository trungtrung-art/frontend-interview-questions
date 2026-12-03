import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent, formatError } from './build';
import { validMd } from './test-helpers';

const MANG = '- { id: hieu-nang, vi: Hiệu năng, en: Performance, nhom: loi-frontend, tang: sau, thu-tu: 5 }\n';
const TU_VUNG = 'INP:\n  vi: Độ trễ tương tác\n  en: Interaction latency\n  phat-am: /aɪ ɛn ˈpiː/\n';

function contentDir(md: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'content-'));
  writeFileSync(join(dir, 'mang.yaml'), MANG);
  writeFileSync(join(dir, 'tu-vung.yaml'), TU_VUNG);
  mkdirSync(join(dir, 'cau-hoi', 'hieu-nang'), { recursive: true });
  writeFileSync(join(dir, 'cau-hoi', 'hieu-nang', 'mau-01.md'), md);
  return dir;
}

const md = validMd().replace('lien-quan: [mau-02]', 'lien-quan: []');

describe('buildContent', () => {
  it('nội dung hợp lệ thì ghi đủ 4 file JSON', () => {
    const dir = contentDir(md);
    const out = join(dir, 'out');
    const result = buildContent(dir, out);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    for (const f of ['areas.json', 'questions.json', 'glossary.json', 'search-index.json']) {
      expect(existsSync(join(out, f))).toBe(true);
    }
    const questions = JSON.parse(readFileSync(join(out, 'questions.json'), 'utf8'));
    expect(questions.map((q: { id: string }) => q.id)).toEqual(['mau-01']);
  });

  it('có lỗi thì không ghi file và trả lỗi kèm vị trí', () => {
    const dir = contentDir(md.replace('là 480ms {e1}.', 'là 480ms.'));
    const out = join(dir, 'out');
    const result = buildContent(dir, out);
    expect(result.ok).toBe(false);
    expect(existsSync(out)).toBe(false);
    expect(result.errors.map(formatError)).toContain(
      'cau-hoi/hieu-nang/mau-01.md:13 [so-lieu] Con số "480ms" cần nhãn bằng chứng {eN} trong cùng câu (đặt trước dấu chấm)',
    );
  });

  it('thư mục cau-hoi trống vẫn hợp lệ', () => {
    const dir = mkdtempSync(join(tmpdir(), 'content-'));
    writeFileSync(join(dir, 'mang.yaml'), MANG);
    writeFileSync(join(dir, 'tu-vung.yaml'), '');
    const result = buildContent(dir);
    expect(result.ok).toBe(true);
    expect(result.bundle?.questions).toEqual([]);
  });

  it('bản đồ hợp lệ: build qua, đếm số mục, JSON của app không chứa bản đồ', () => {
    const dir = contentDir(md);
    mkdirSync(join(dir, 'ban-do'));
    writeFileSync(
      join(dir, 'ban-do', 'hieu-nang.yaml'),
      readFileSync(new URL('./fixtures/ban-do/hieu-nang.yaml', import.meta.url), 'utf8').replace('lien-quan: [mau-02]', 'lien-quan: []'),
    );
    const out = join(dir, 'out');
    const result = buildContent(dir, out);
    expect(result.errors).toEqual([]);
    expect(result.soMucBanDo).toBe(2);
    const files = ['areas.json', 'questions.json', 'glossary.json', 'search-index.json'];
    for (const f of files) {
      const text = readFileSync(join(out, f), 'utf8');
      expect(text).not.toContain('mau-02');
      expect(text).not.toContain('Trang đầu tải chậm');
    }
  });

  it('bản đồ sai thì build dừng, lỗi có file:dòng', () => {
    const dir = contentDir(md);
    mkdirSync(join(dir, 'ban-do'));
    writeFileSync(
      join(dir, 'ban-do', 'hieu-nang.yaml'),
      readFileSync(new URL('./fixtures/ban-do/hieu-nang.yaml', import.meta.url), 'utf8').replace('trang-thai: xong', 'trang-thai: cho-viet'),
    );
    const out = join(dir, 'out');
    const result = buildContent(dir, out);
    expect(result.ok).toBe(false);
    expect(existsSync(out)).toBe(false);
    expect(result.errors.map(formatError)).toEqual([
      'ban-do/hieu-nang.yaml:2 [ban-do] đã có câu cau-hoi/hieu-nang/mau-01.md nên trang-thai phải là xong (đang là cho-viet)',
    ]);
  });
});
