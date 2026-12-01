import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { docTokens, tiLeTuongPhan } from './tuong-phan';

// Không dùng `new URL('…', import.meta.url)`: trong project jsdom, Vite đổi cú pháp đó thành URL asset.
const CSS = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'tokens.css'), 'utf8');
const TOKENS = docTokens(CSS);

const BA_BIEN_THE = ['nhom-loi', 'nhom-ngoai', 'nhom-ai', 'diem-chua', 'diem-tam', 'diem-chac', 'bc-chay', 'bc-nguon', 'bc-chua-kiem'];
const NHOM = ['nhom-loi', 'nhom-ngoai', 'nhom-ai'];
const KHAC = ['diem-chua', 'diem-tam', 'diem-chac', 'bc-chay', 'bc-nguon', 'bc-chua-kiem'];

/** Spec mục 4, cộng canh-bao-nhat (nền băng cảnh báo). */
const BAT_BUOC = [
  'nen', 'be-mat', 'be-mat-2', 'chu', 'chu-phu', 'vien',
  'thuong-hieu', 'thuong-hieu-nhat', 'tren-thuong-hieu',
  ...BA_BIEN_THE.flatMap((t) => [t, `${t}-nhat`, `${t}-dam`]),
  'canh-bao', 'canh-bao-nhat', 'loi', 'on',
];

/** [màu chữ, màu nền]: chữ thường, cần ≥ 4.5:1. Mỗi cặp ứng với một chỗ dùng thật trong giao diện. */
const CAP_CHU: [string, string][] = [
  ['chu', 'nen'], ['chu', 'be-mat'], ['chu', 'be-mat-2'], ['chu', 'thuong-hieu-nhat'],
  ['chu', 'diem-chua-nhat'], // nội dung trong Callout "Bẫy"
  ['chu', 'nhom-loi-nhat'], ['chu', 'nhom-ngoai-nhat'], ['chu', 'nhom-ai-nhat'],
  ['chu-phu', 'nen'], ['chu-phu', 'be-mat'], ['chu-phu', 'be-mat-2'], ['chu-phu', 'thuong-hieu-nhat'],
  ['thuong-hieu', 'nen'], ['thuong-hieu', 'be-mat'], ['thuong-hieu', 'be-mat-2'], ['thuong-hieu', 'thuong-hieu-nhat'],
  ['thuong-hieu', 'diem-chua-nhat'], // liên kết trong Callout "Bẫy"
  ['tren-thuong-hieu', 'thuong-hieu'],
  ['tren-thuong-hieu', 'nhom-ai-dam'], // đầu cuối của gradient thẻ hero
  ['canh-bao', 'canh-bao-nhat'],
  ['loi', 'nen'], ['loi', 'be-mat'], ['on', 'nen'], ['on', 'be-mat'],
  ...NHOM.flatMap((g): [string, string][] => [[`${g}-dam`, `${g}-nhat`], [`${g}-dam`, 'be-mat'], [`${g}-dam`, 'nen']]),
  ...KHAC.flatMap((g): [string, string][] => [[`${g}-dam`, `${g}-nhat`], [`${g}-dam`, 'be-mat']]),
];

/** [màu thành phần, màu kề bên]: viền ô nhập, chấm màu, thanh tiến độ, viền nút chấm; cần ≥ 3:1. */
const CAP_UI: [string, string][] = [
  ['vien', 'nen'], ['vien', 'be-mat'],
  ...NHOM.flatMap((g): [string, string][] => [[g, 'be-mat'], [g, 'nen'], [g, 'be-mat-2']]),
  ...KHAC.map((g): [string, string] => [g, 'be-mat']),
];

function duoiNguong(cap: [string, string][], bang: Record<string, string>, nguong: number): string[] {
  return cap
    .map(([chu, nen]) => ({ cap: `${chu} / ${nen}`, tiLe: tiLeTuongPhan(bang[chu], bang[nen]) }))
    .filter((x) => !(x.tiLe >= nguong))
    .map((x) => `${x.cap}: ${x.tiLe.toFixed(2)}`);
}

describe('tokens.css', () => {
  it('mọi tên trong danh sách cặp đều là token bắt buộc', () => {
    const ten = [...CAP_CHU, ...CAP_UI].flat();
    expect(ten.filter((t) => !BAT_BUOC.includes(t))).toEqual([]);
  });

  it('đủ token bắt buộc ở chế độ sáng, chế độ tối có đúng cùng bộ khóa', () => {
    expect(Object.keys(TOKENS.sang).sort()).toEqual([...BAT_BUOC].sort());
    expect(Object.keys(TOKENS.toi).sort()).toEqual([...BAT_BUOC].sort());
  });

  it('khối tối theo hệ thống và khối data-theme="toi" giống hệt nhau', () => {
    expect(TOKENS.toiHeThong).toEqual(TOKENS.toi);
  });

  for (const che of ['sang', 'toi'] as const) {
    it(`${che}: chữ thường ≥ 4.5:1`, () => {
      expect(duoiNguong(CAP_CHU, TOKENS[che], 4.5)).toEqual([]);
    });

    it(`${che}: thành phần giao diện ≥ 3:1`, () => {
      expect(duoiNguong(CAP_UI, TOKENS[che], 3)).toEqual([]);
    });
  }
});
