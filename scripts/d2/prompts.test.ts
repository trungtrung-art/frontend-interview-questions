import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DIR = new URL('../../docs/superpowers/d2/', import.meta.url);
const doc = (f: string) => readFileSync(new URL(f, DIR), 'utf8');

/** Biến bắt buộc của từng prompt. Sửa prompt mà làm mất biến thì test đỏ. */
const BIEN: Record<string, string[]> = {
  'prompt-tim.md': ['MANG', 'TEN_MANG', 'TANG', 'TIEN_TO_ID', 'SO_MUC', 'NHOM_GOI_Y', 'CAU_DA_CO', 'FILE_BAN_DO', 'NGAY'],
  'prompt-viet.md': ['ID', 'MANG', 'FILE_BAN_DO', 'FILE', 'THU_MUC_REPRO', 'FILE_NHAP_TU_VUNG', 'FILE_GHI_CHU', 'CUNG_LO', 'NGAY', 'VONG', 'BAO_CAO'],
  'prompt-kiem.md': ['ID', 'FILE', 'FILE_KET_QUA', 'VONG', 'NGAY'],
  'prompt-nha-tuyen-dung.md': ['ID', 'FILE', 'FILE_BAN_DO', 'FILE_KET_QUA', 'VONG', 'NGAY'],
};

type Json = { [k: string]: unknown };

/** Mọi object có `required` thì required ⊆ properties (điều kiện Workflow đòi ở schema). */
function kiemRequired(s: unknown, path = '$'): string[] {
  if (!s || typeof s !== 'object') return [];
  const o = s as Json;
  const loi: string[] = [];
  if (Array.isArray(o.required)) {
    const props = Object.keys((o.properties as Json) ?? {});
    for (const r of o.required as string[]) if (!props.includes(r)) loi.push(`${path}.required: ${r}`);
  }
  for (const [k, v] of Object.entries(o)) loi.push(...kiemRequired(v, `${path}.${k}`));
  return loi;
}

describe('prompt 4 vai', () => {
  for (const [file, bien] of Object.entries(BIEN)) {
    it(`${file}: có đủ biến bắt buộc, không có biến lạ`, () => {
      const text = doc(file);
      for (const b of bien) expect(text, `thiếu {{${b}}}`).toContain(`{{${b}}}`);
      const coTrongFile = new Set([...text.matchAll(/\{\{([A-Z_]+)\}\}/g)].map((m) => m[1]));
      expect([...coTrongFile].filter((b) => !bien.includes(b))).toEqual([]);
    });

    it(`${file}: cấm commit, có ràng buộc NFC và ký tự vô hình`, () => {
      const text = doc(file);
      expect(text).toContain('git commit');
      expect(text).toContain('NFC');
      expect(text).toContain('U+200B');
    });
  }

  it('hai vai kiểm không được đọc báo cáo của nhau và ghi chú của người viết', () => {
    expect(doc('prompt-kiem.md')).toMatch(/Không được đọc[\s\S]*viet-\{\{ID\}\}\.md[\s\S]*cham-\{\{ID\}\}\.json/);
    expect(doc('prompt-nha-tuyen-dung.md')).toMatch(/Không được đọc[\s\S]*viet-\{\{ID\}\}\.md[\s\S]*kiem-\{\{ID\}\}\.json/);
  });

  it('vai viết không sửa tu-vung.yaml và chạy kiem-cau', () => {
    const text = doc('prompt-viet.md');
    expect(text).toContain('**không** sửa `content/tu-vung.yaml`');
    expect(text).toContain('npm run kiem-cau -- "{{FILE}}" "{{FILE_NHAP_TU_VUNG}}"');
  });

  it('phiên bản hiện hành tính tại {{NGAY}} ở vai tìm, viết, kiểm', () => {
    for (const f of ['prompt-tim.md', 'prompt-viet.md', 'prompt-kiem.md']) {
      const text = doc(f);
      expect(text, f).toContain('bản ổn định mới nhất tại {{NGAY}}');
      expect(text, f).toContain('dòng Active LTS tại {{NGAY}}, ghi số phiên bản');
      expect(text, f).toContain('ấn bản ECMA-262 đã phát hành');
      expect(text, f).toContain('phải ghi rõ là draft');
    }
  });

  it('trích dẫn nguồn: WebFetch xin nguyên văn và đối chiếu lại bằng curl', () => {
    for (const f of ['prompt-tim.md', 'prompt-viet.md', 'prompt-kiem.md']) {
      expect(doc(f), f).toContain('"trích nguyên văn đoạn chứa …"');
      expect(doc(f), f).toContain('curl -sL "<url>"');
    }
    const kiem = doc('prompt-kiem.md');
    expect(kiem).toContain('trích chỉ đỡ một ý thì không được `DAT`');
    expect(kiem).toContain('React may throw away the cached value if there is a specific reason to do that.');
    expect(kiem).toContain('Xác nhận điều kiện thoát 1');
    expect(kiem).toContain('So từng mục `##` của bản VI với mục tương ứng của bản EN');
  });

  it('độ dài trả lời mẫu: vai viết và nhà tuyển dụng dùng cùng ngưỡng 150 từ', () => {
    expect(doc('prompt-viet.md')).toContain('120–150 từ ở bản EN');
    const ntd = doc('prompt-nha-tuyen-dung.md');
    for (const s of ['**Không quá 150 từ** mới được 4', '151–170 từ tối đa 3', 'trên 170 từ tối đa 2']) expect(ntd).toContain(s);
  });

  it('vai viết liệt kê đủ đơn vị của quy tắc con số', () => {
    const src = readFileSync(new URL('../content/rules/numbers.ts', import.meta.url), 'utf8');
    const nhom = /\(\?:([^)]*)\)\(\?!/.exec(src)![1];
    const donVi = nhom.split('|').map((u) => u.replace(/s\?$/, '').replace(/\\/g, ''));
    const text = doc('prompt-viet.md');
    for (const u of donVi) expect(text, u).toContain(u);
  });

  it('ví dụ phiếu chấm là một bài trượt, tổng điểm khớp, mỗi tiêu chí có điểm yếu', () => {
    const viDu = /## Định dạng đầu ra[\s\S]*?```json\n([\s\S]*?)\n```/.exec(doc('prompt-nha-tuyen-dung.md'))![1];
    const c = JSON.parse(viDu) as { tieuChi: { diem: number; diemYeu: unknown[] }[]; tongDiem: number; ketLuan: string };
    expect(c.ketLuan).toBe('TRUOT');
    expect(c.tongDiem).toBe(c.tieuChi.reduce((a, t) => a + t.diem, 0));
    for (const t of c.tieuChi) expect(t.diemYeu.length).toBeGreaterThan(0);
  });

  it('nhà tuyển dụng: ngưỡng đạt 20/24, không tiêu chí dưới 3, 4 cờ đỏ', () => {
    const text = doc('prompt-nha-tuyen-dung.md');
    expect(text).toContain('`tongDiem` ≥ 20');
    expect(text).toContain('**không** tiêu chí nào dưới 3');
    for (const co of ['bia-giai-thoai-hoac-so-lieu', 'loi-thoi', 'lac-de', 'lech-vi-en']) expect(text).toContain(`\`${co}\``);
  });
});

describe('schema JSON', () => {
  for (const ten of ['schema-viet.json', 'schema-kiem.json', 'schema-cham.json']) {
    it(`${ten}: JSON hợp lệ, gốc là object, required ⊆ properties`, () => {
      const s = JSON.parse(doc(ten)) as Json;
      expect(s.type).toBe('object');
      expect(kiemRequired(s)).toEqual([]);
    });
  }

  it('ví dụ JSON trong prompt kiểm và prompt nhà tuyển dụng có đủ trường bắt buộc ở gốc', () => {
    for (const [prompt, schema] of [
      ['prompt-kiem.md', 'schema-kiem.json'],
      ['prompt-nha-tuyen-dung.md', 'schema-cham.json'],
      ['prompt-viet.md', 'schema-viet.json'],
    ]) {
      const viDu = /## (?:Định dạng đầu ra|Đầu ra)[\s\S]*?```json\n([\s\S]*?)\n```/.exec(doc(prompt))![1].replace('"{{ID}}"', '"x"');
      const obj = JSON.parse(viDu) as Json;
      const s = JSON.parse(doc(schema)) as Json;
      expect(Object.keys(obj).sort(), prompt).toEqual(Object.keys(s.properties as Json).sort());
    }
  });
});

describe('kịch bản lô lo.workflow.js', () => {
  const src = doc('lo.workflow.js');

  it('schema chép trong kịch bản khớp file schema', () => {
    const chep = [...src.matchAll(/\/\*BEGIN (schema-[a-z]+\.json)\*\/([\s\S]*?)\/\*END\*\//g)];
    expect(chep.map((m) => m[1]).sort()).toEqual(['schema-cham.json', 'schema-kiem.json', 'schema-viet.json']);
    for (const [, ten, json] of chep) expect(JSON.parse(json), ten).toEqual(JSON.parse(doc(ten)));
  });

  it('truyền đủ biến của 3 prompt viết/kiểm/nhà tuyển dụng', () => {
    for (const f of ['prompt-viet.md', 'prompt-kiem.md', 'prompt-nha-tuyen-dung.md']) {
      for (const b of BIEN[f]) expect(src, `${f}: ${b}`).toMatch(new RegExp(`\\b${b}\\b\\s*[:,]`));
    }
  });

  // Chạy thử kịch bản với agent giả để kiểm logic điều phối.
  type Opts = { label: string; phase: string; schema: Json };
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (...a: string[]) => (...x: unknown[]) => Promise<unknown>;
  const body = src.replace(/^export const meta/m, 'const meta');

  const viet = (id: string, dat = true) => ({
    id, vong: 0, fileCau: `content/cau-hoi/react/${id}.md`, thuMucRepro: '', fileTuVungNhap: '',
    kiemCauDat: dat, kiemCauOutput: dat ? '✓' : '✗', reproDat: true, tomTatSua: '',
  });
  const kiem = (id: string, ketQua = 'DAT') => ({
    id, vong: 0, phienBan: [], ketLuan: ketQua === 'DAT' ? 'DAT' : 'TRUOT', tomTat: '',
    khangDinh: [{ stt: 1, ngonNgu: 'vi', dong: 1, trichBai: 'x', bangChung: 'e1', ketQua, nguon: '', trichNguon: '', lyDo: '', deXuat: '' }],
  });
  const cham = (id: string, diem: number[], coDo: string[] = []) => ({
    id, vong: 0, hoiDon: [], canSua: [], tongDiem: diem.reduce((a, b) => a + b, 0), ketLuan: 'DAT',
    tieuChi: diem.map((d, i) => ({ so: i + 1, ten: `t${i + 1}`, diem: d, canCu: ['x'], lyDo: '' })),
    coDo: coDo.map((loai) => ({ loai, trichBai: 'x', giaiThich: 'y' })),
  });

  /** kichBan(id, vong) trả về [viết, kiểm, chấm] cho vòng đó. */
  async function chay(ids: string[], kichBan: (id: string, vong: number) => [unknown, unknown, unknown]) {
    const goi: { label: string; prompt: string }[] = [];
    const dangViet = new Set<string>();
    let maxDangChay = 0;
    const agent = async (prompt: string, opts: Opts) => {
      goi.push({ label: opts.label, prompt });
      const m = /^(Viết|Kiểm sự thật|Nhà tuyển dụng) (\S+) · vòng (\d)$/.exec(opts.label)!;
      const [, vai, id, vong] = m;
      dangViet.add(id);
      maxDangChay = Math.max(maxDangChay, dangViet.size);
      await new Promise((r) => setTimeout(r, 1));
      const kq = kichBan(id, Number(vong));
      if (vai !== 'Viết') dangViet.delete(id);
      if (vai === 'Viết' && !(kq[0] as { kiemCauDat: boolean }).kiemCauDat) dangViet.delete(id);
      return kq[vai === 'Viết' ? 0 : vai === 'Kiểm sự thật' ? 1 : 2];
    };
    const parallel = async (thunks: (() => Promise<unknown>)[]) => Promise.all(thunks.map((t) => t().catch(() => null)));
    const fn = new AsyncFunction('agent', 'parallel', 'pipeline', 'phase', 'log', 'args', 'budget', body);
    const kq = (await fn(agent, parallel, undefined, () => {}, () => {}, { lo: 1, mang: 'react', ids, ngay: '2026-12-10' }, {})) as {
      tongKet: Record<string, number>;
      ketQua: { id: string; trangThai: string; soVongSua: number; tongDiem?: number }[];
    };
    return { kq, goi, maxDangChay };
  }

  it('đạt ngay vòng 0: 3 agent mỗi câu, prompt trỏ tới file prompt và có biến', async () => {
    const { kq, goi } = await chay(['react-01'], (id) => [viet(id), kiem(id), cham(id, [4, 4, 3, 3, 3, 3])]);
    expect(kq.ketQua).toEqual([expect.objectContaining({ id: 'react-01', trangThai: 'xong', soVongSua: 0, tongDiem: 20 })]);
    expect(goi.map((g) => g.label)).toEqual(['Viết react-01 · vòng 0', 'Kiểm sự thật react-01 · vòng 0', 'Nhà tuyển dụng react-01 · vòng 0']);
    expect(goi[0].prompt).toContain('Đọc file docs/superpowers/d2/prompt-viet.md');
    expect(goi[0].prompt).toContain('- {{FILE}} = content/cau-hoi/react/react-01.md');
    expect(goi[0].prompt).toContain('- {{FILE_NHAP_TU_VUNG}} = content/.nhap/tu-vung-react-01.yaml');
    expect(goi[1].prompt).toContain('- {{FILE_KET_QUA}} = content/.nhap/kiem-react-01.json');
    expect(goi[2].prompt).toContain('- {{FILE_KET_QUA}} = content/.nhap/cham-react-01.json');
  });

  it('trượt vòng 0 (điểm 19), đạt vòng 1: báo cáo vòng trước được đưa cho người viết', async () => {
    const { kq, goi } = await chay(['react-02'], (id, vong) =>
      vong === 0 ? [viet(id), kiem(id), cham(id, [4, 4, 4, 3, 2, 2])] : [viet(id), kiem(id), cham(id, [4, 4, 4, 4, 3, 3])],
    );
    expect(kq.ketQua[0]).toMatchObject({ trangThai: 'xong', soVongSua: 1, tongDiem: 22 });
    const vietVong1 = goi.find((g) => g.label === 'Viết react-02 · vòng 1')!;
    expect(vietVong1.prompt).toContain('"phieuCham"');
    expect(vietVong1.prompt).toContain('"kiemSuThat"');
  });

  it('tiêu chí dưới 3 là trượt dù tổng ≥ 20; cờ đỏ là trượt; khẳng định SAI là trượt', async () => {
    const { kq } = await chay(['a-01', 'a-02', 'a-03'], (id) => {
      if (id === 'a-01') return [viet(id), kiem(id), cham(id, [4, 4, 4, 4, 4, 2])];
      if (id === 'a-02') return [viet(id), kiem(id), cham(id, [4, 4, 4, 4, 4, 4], ['lech-vi-en'])];
      return [viet(id), kiem(id, 'SAI'), cham(id, [4, 4, 4, 4, 4, 4])];
    });
    expect(kq.ketQua.map((r) => [r.id, r.trangThai, r.soVongSua])).toEqual([
      ['a-01', 'can-nguoi-quyet', 2],
      ['a-02', 'can-nguoi-quyet', 2],
      ['a-03', 'can-nguoi-quyet', 2],
    ]);
    expect(kq.tongKet).toEqual({ xong: 0, canNguoiQuyet: 3, loi: 0 });
  });

  it('trượt cả 3 lần viết thì dừng: tối đa 2 vòng sửa, 9 agent', async () => {
    const { kq, goi } = await chay(['b-01'], (id) => [viet(id), kiem(id, 'THIEU_NGUON'), cham(id, [4, 4, 4, 4, 4, 4])]);
    expect(kq.ketQua[0].trangThai).toBe('can-nguoi-quyet');
    expect(goi).toHaveLength(9);
  });

  it('bài nộp chưa qua kiem-cau thì không gọi hai vai kiểm, tính là một vòng', async () => {
    const { kq, goi } = await chay(['c-01'], (id, vong) =>
      vong === 0 ? [viet(id, false), null, null] : [viet(id), kiem(id), cham(id, [4, 4, 3, 3, 3, 3])],
    );
    expect(kq.ketQua[0]).toMatchObject({ trangThai: 'xong', soVongSua: 1 });
    expect(goi.map((g) => g.label)[1]).toBe('Viết c-01 · vòng 1');
  });

  it('tối đa 5 câu chạy cùng lúc, kết quả giữ thứ tự id', async () => {
    const ids = Array.from({ length: 10 }, (_, i) => `react-${String(i + 1).padStart(2, '0')}`);
    const { kq, maxDangChay } = await chay(ids, (id) => [viet(id), kiem(id), cham(id, [4, 4, 4, 4, 4, 4])]);
    expect(maxDangChay).toBeLessThanOrEqual(5);
    expect(maxDangChay).toBe(5);
    expect(kq.ketQua.map((r) => r.id)).toEqual(ids);
    expect(kq.tongKet).toEqual({ xong: 10, canNguoiQuyet: 0, loi: 0 });
  });

  it('args sai thì dừng ngay', async () => {
    const fn = new AsyncFunction('agent', 'parallel', 'pipeline', 'phase', 'log', 'args', 'budget', body);
    await expect(fn(null, null, null, () => {}, () => {}, { lo: 1, mang: 'react', ids: [], ngay: '2026-12-10' }, {})).rejects.toThrow(
      'args phải có dạng',
    );
  });
});
