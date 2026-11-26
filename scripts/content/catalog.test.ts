import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadCatalog } from './catalog';

function dirWith(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

const MANG = `
- id: react
  vi: React và framework
  en: React & frameworks
  nhom: loi-frontend
  tang: sau
  thu-tu: 4
- id: hieu-nang
  vi: Hiệu năng
  en: Performance
  nhom: loi-frontend
  tang: sau
  thu-tu: 5
`;

const TU_VUNG = `
INP:
  day-du: Interaction to Next Paint
  vi: Độ trễ tương tác
  en: Interaction latency
  phat-am: /aɪ ɛn ˈpiː/
`;

describe('loadCatalog', () => {
  it('đọc mảng (sắp theo thu-tu) và thuật ngữ', () => {
    const { areas, glossary, errors } = loadCatalog(dirWith({ 'mang.yaml': MANG, 'tu-vung.yaml': TU_VUNG }));
    expect(errors).toEqual([]);
    expect(areas.map((a) => a.id)).toEqual(['react', 'hieu-nang']);
    expect(glossary.INP['phat-am']).toBe('/aɪ ɛn ˈpiː/');
  });

  it('tu-vung.yaml rỗng nghĩa là chưa có thuật ngữ', () => {
    const { glossary, errors } = loadCatalog(dirWith({ 'mang.yaml': MANG, 'tu-vung.yaml': '' }));
    expect(errors).toEqual([]);
    expect(glossary).toEqual({});
  });

  it('báo lỗi khi id mảng trùng', () => {
    const { errors } = loadCatalog(dirWith({ 'mang.yaml': MANG + MANG, 'tu-vung.yaml': '' }));
    expect(errors.some((e) => e.message.includes('bị trùng'))).toBe(true);
  });

  it('báo lỗi khi thuật ngữ thiếu phat-am', () => {
    const { errors } = loadCatalog(
      dirWith({ 'mang.yaml': MANG, 'tu-vung.yaml': TU_VUNG.replace(/ {2}phat-am.*\n/, '') }),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toContain('INP');
    expect(errors[0].message).toContain('phat-am');
  });

  it('báo lỗi khi thiếu file', () => {
    const { errors } = loadCatalog(dirWith({}));
    expect(errors.map((e) => e.file).sort()).toEqual(['mang.yaml', 'tu-vung.yaml']);
  });
});
