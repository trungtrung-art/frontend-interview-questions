import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { SECTIONS_DE_BAI } from '../../../shared/content-types';
import { ICON_MUC } from './icon-muc';
import { ICON_MAC_DINH, iconCuaMang, LOP_NHOM, MANG_ICON, MAU_TRANG_THAI } from './mang-giao-dien';

const MANG_YAML = resolve(dirname(fileURLToPath(import.meta.url)), '../../../content/mang.yaml');

describe('bảng tra mảng', () => {
  it('có đúng 14 id của content/mang.yaml', () => {
    const ids = (parse(readFileSync(MANG_YAML, 'utf8')) as { id: string }[]).map((m) => m.id);
    expect(ids).toHaveLength(14);
    expect(Object.keys(MANG_ICON).sort()).toEqual([...ids].sort());
  });

  it('mảng không có trong bảng dùng icon mặc định', () => {
    expect(iconCuaMang('khong-co')).toBe(ICON_MAC_DINH);
    expect(iconCuaMang('react')).toBe(MANG_ICON.react);
  });

  it('3 nhóm đều có class màu, mỗi trạng thái có màu chip', () => {
    expect(Object.keys(LOP_NHOM).sort()).toEqual(['ai-senior', 'loi-frontend', 'ngoai-frontend']);
    expect(LOP_NHOM['ngoai-frontend'].chip).toBe('bg-nhom-ngoai-nhat text-nhom-ngoai-dam');
    expect(Object.keys(MAU_TRANG_THAI).sort()).toEqual(['chac', 'chua-hoc', 'dang-hoc', 'den-han']);
  });

  it('8 key mục đều có icon', () => {
    expect(Object.keys(ICON_MUC).sort()).toEqual(
      ['bay', 'cach-xu-ly', 'cau-hoi', 'danh-doi', 'dao-sau', 'so-do', 'tinh-huong', 'tra-loi-mau'],
    );
    for (const k of SECTIONS_DE_BAI) expect(ICON_MUC[k]).toBeDefined();
  });
});
