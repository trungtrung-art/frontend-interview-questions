import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { phanQuyet, type PhanQuyet } from './doi-chieu';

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

  it('hai vai kiểm tự đối chiếu bằng --vai của mình, không gọi bản in cả hai phần', () => {
    for (const [f, vai] of [['prompt-kiem.md', 'kiem'], ['prompt-nha-tuyen-dung.md', 'cham']]) {
      const text = doc(f);
      expect(text, f).toContain(`npm run d2 -- doi-chieu {{ID}} --vai ${vai} --vong {{VONG}}`);
      for (const m of text.matchAll(/npm run d2 -- doi-chieu \{\{ID\}\}([^`]*)`/g)) expect(m[1], f).toContain(`--vai ${vai}`);
    }
    expect(doc('prompt-kiem.md')).toContain('`curl` mỗi URL **một lần** vào thư mục scratchpad của bạn');
    expect(doc('prompt-kiem.md')).toContain('npm run d2 -- tai-nguon {{ID}}');
  });

  it('vai kiểm: khẳng định theo đoạn có bằng chứng, đọc hết đoạn, grep trên bản tai-nguon thay vì curl lại từng trích', () => {
    const text = doc('prompt-kiem.md');
    expect(text).toContain('**Khẳng định theo đoạn có bằng chứng.**');
    expect(text).toContain('**Đọc hết đoạn**');
    expect(text).toContain('**ít nhất một khẳng định cho mỗi `eN` khác nhau**');
    expect(text).toContain('mỗi cặp (đoạn, `eN`)');
    expect(text).toContain('`content/.nhap/nguon/{{ID}}/` (trang nguồn đã tải bằng `tai-nguon`)');
    expect(text).toContain('**Chỉ dùng `curl` hoặc WebFetch cho bằng chứng mà `_ket-qua.json` báo lỗi**');
    for (const cu of ['60%', 'Mọi câu văn có `{eN}`', 'phải được đối chiếu bằng `curl`']) expect(text, cu).not.toContain(cu);
    // Khớp luật gộp của doi-chieu.
    expect(text).toContain('**ít nhất một mảnh ≥ 20 ký tự lấy từ chính trang của từng nguồn**');
    expect(text).toContain('**Không gộp** nguồn đã tải với bằng chứng `chay`');
    expect(text).toContain('thêm khẳng định cho cùng đoạn** (mỗi khẳng định tối đa 2 mảnh trích mỗi bằng chứng)');
    expect(text).toContain('kể cả khi chỉ có một `eN`');
    expect(text).toContain('mảnh ≥ 40 ký tự có trên **chính** file `<eN>.txt` của nó và không có trên mọi trang đã tải khác của câu');
    expect(text).toContain('ba dấu chấm `...` **không** phải dấu nối');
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
    kiemCauDat: dat, kiemCauOutput: dat ? '✓' : '✗ lỗi kiem-cau', reproDat: true, tomTatSua: '',
  });
  /** Đoạn có bằng chứng duy nhất của bài giả; báo cáo kiểm giả có một khẳng định (theo đoạn) cho nó. */
  const CAU_E1 = 'Đoạn giả có một bằng chứng {e1}.';
  const kiem = (id: string, ketQua = 'DAT', o: { trichNguon?: string; tomTat?: string; bangChung?: string[] } = {}) => ({
    id, vong: 0, phienBan: [], ketLuan: ketQua === 'DAT' ? 'DAT' : 'TRUOT', tomTat: o.tomTat ?? '',
    bangChungDaKiem: [{ id: 'e1', loai: 'nguon', moDuoc: true, trich: 'trích nguyên văn đủ dài từ nguồn' }],
    khangDinh: [
      { stt: 1, ngonNgu: 'vi', dong: 1, trichBai: CAU_E1, bangChung: o.bangChung ?? ['e1'], doiUng: 0, ketQua, nguon: 'https://x', trichNguon: o.trichNguon ?? 'x', lyDo: '', deXuat: '' },
    ],
  });
  /** Số câu hỏi dồn trả lời được mặc định khớp điểm tiêu chí 5 (4 → 3/3, 3 → 2/3, còn lại → 1/3). */
  const cham = (id: string, diem: number[], coDo: string[] = [], o: { traLoi?: number; marker?: string } = {}) => {
    const traLoi = o.traLoi ?? (diem[4] === 4 ? 3 : diem[4] === 3 ? 2 : 1);
    return {
      id, vong: 0, canSua: o.marker ? [{ viTri: 'vi', viec: o.marker }] : [], tongDiem: diem.reduce((a, b) => a + b, 0), ketLuan: 'DAT',
      tieuChi: diem.map((d, i) => ({ so: i + 1, ten: `t${i + 1}`, diem: d, canCu: ['x'], diemYeu: [{ trich: 'x', giaiThich: 'y' }], lyDo: '' })),
      hoiDon: [0, 1, 2].map((i) => ({ cauHoi: `q${i}`, traLoiDuoc: i < traLoi, doanTraLoi: i < traLoi ? 'x' : 'không trả lời được' })),
      coDo: coDo.map((loai) => ({ loai, trichBai: 'x', giaiThich: 'y' })),
    };
  };
  const DC_SACH = { kiem: [], cham: [] };
  /** Bài giả: mọi trích dẫn 'x' của báo cáo giả đều có trong bài; một đoạn có {e1} (bằng chứng duy nhất, loại nguon). */
  const BAI_GIA = ['---', 'id: x', '---', '', ':::vi', 'x', '', CAU_E1, ':::', '', ':::bang-chung', '- id: e1', '  loai: nguon', '  url: https://x', ':::', ''].join('\n');
  /** Phần thêm cho agent Đối chiếu giả: lỗi cộng thêm (giả lập trích dẫn không có trong bài thật) hoặc ghi đè phán quyết. */
  type DcThem = { kiem?: string[]; cham?: string[]; ghiDe?: Partial<PhanQuyet>; dong?: string; dongDocLai?: string };

  type KichBan = (id: string, vong: number, lai: boolean) => [unknown, unknown, unknown, (DcThem | null)?];

  /** kichBan(id, vong, lai) trả về [viết, kiểm, chấm, đối chiếu] cho vòng đó; `lai` là lượt kiểm/chấm lại. */
  async function chay(ids: string[], kichBan: KichBan) {
    const goi: { label: string; prompt: string; opts: Opts }[] = [];
    const dangChay = new Map<string, number>();
    let maxDangChay = 0;
    const agent = async (prompt: string, opts: Opts) => {
      goi.push({ label: opts.label, prompt, opts });
      const m = /^(Viết|Kiểm sự thật|Nhà tuyển dụng|Đối chiếu) (\S+) · vòng (\d)( · lại)?( · đọc lại)?$/.exec(opts.label);
      if (!m) throw new Error(`label lạ: ${opts.label}`);
      const [, vai, id, vong, lai, docLai] = m;
      dangChay.set(id, (dangChay.get(id) ?? 0) + 1);
      maxDangChay = Math.max(maxDangChay, [...dangChay.values()].filter((n) => n > 0).length);
      await new Promise((r) => setTimeout(r, 1));
      dangChay.set(id, dangChay.get(id)! - 1);
      const kq = kichBan(id, Number(vong), Boolean(lai));
      if (vai === 'Viết') return kq[0];
      if (vai === 'Kiểm sự thật') return kq[1];
      if (vai === 'Nhà tuyển dụng') return kq[2];
      // Agent Đối chiếu giả chạy đúng hàm phanQuyet thật trên báo cáo của lượt kiểm/chấm gần nhất (giả lập file trên đĩa).
      if (kq[3] === null) return null;
      const them: DcThem = kq[3] ?? DC_SACH;
      const tren = (vaiLay: 'Kiểm sự thật' | 'Nhà tuyển dụng') =>
        [...goi].reverse().find((g) => g.label.startsWith(`${vaiLay} ${id} · vòng ${vong}`));
      const lay = (vaiLay: 'Kiểm sự thật' | 'Nhà tuyển dụng', i: 1 | 2) => {
        const g = tren(vaiLay);
        const k = g ? kichBan(id, Number(vong), g.label.endsWith(' · lại'))[i] : null;
        return k ?? undefined;
      };
      const pq = phanQuyet(BAI_GIA, lay('Kiểm sự thật', 1), lay('Nhà tuyển dụng', 2));
      if (them.kiem?.length) Object.assign(pq, { kiemDat: false, loi: { ...pq.loi, kiem: [...pq.loi.kiem, ...them.kiem] } });
      if (them.cham?.length) Object.assign(pq, { chamDat: false, loi: { ...pq.loi, cham: [...pq.loi.cham, ...them.cham] } });
      // Agent Đối chiếu thật chỉ trả nguyên dòng stdout; kịch bản tự parse.
      if (docLai && them.dongDocLai !== undefined) return { dong: them.dongDocLai };
      if (!docLai && them.dong !== undefined) return { dong: them.dong };
      return { dong: JSON.stringify({ ...pq, ...them.ghiDe }) };
    };
    const parallel = async (thunks: (() => Promise<unknown>)[]) => Promise.all(thunks.map((t) => t().catch(() => null)));
    const fn = new AsyncFunction('agent', 'parallel', 'pipeline', 'phase', 'log', 'args', 'budget', body);
    const kq = (await fn(agent, parallel, undefined, () => {}, () => {}, { lo: 1, mang: 'react', ids, ngay: '2026-12-10' }, {})) as {
      tongKet: Record<string, number>;
      ketQua: { id: string; trangThai: string; soVongSua: number; tongDiem?: number; lyDo?: string }[];
    };
    const nhan = goi.map((g) => g.label);
    const prompt = (label: string) => goi.find((g) => g.label === label)!.prompt;
    return { kq, goi, nhan, prompt, maxDangChay };
  }

  it('đạt ngay vòng 0: viết, hai vai kiểm, đối chiếu; prompt trỏ tới file prompt và có biến', async () => {
    const { kq, nhan, prompt, goi } = await chay(['react-01'], (id) => [viet(id), kiem(id), cham(id, [4, 4, 3, 3, 3, 3])]);
    expect(kq.ketQua).toEqual([expect.objectContaining({ id: 'react-01', trangThai: 'xong', soVongSua: 0, tongDiem: 20 })]);
    expect(nhan).toEqual([
      'Viết react-01 · vòng 0',
      'Kiểm sự thật react-01 · vòng 0',
      'Nhà tuyển dụng react-01 · vòng 0',
      'Đối chiếu react-01 · vòng 0',
    ]);
    expect(prompt('Viết react-01 · vòng 0')).toContain('Đọc file docs/superpowers/d2/prompt-viet.md');
    expect(prompt('Viết react-01 · vòng 0')).toContain('- {{FILE}} = content/cau-hoi/react/react-01.md');
    expect(prompt('Viết react-01 · vòng 0')).toContain('- {{FILE_NHAP_TU_VUNG}} = content/.nhap/tu-vung-react-01.yaml');
    expect(prompt('Kiểm sự thật react-01 · vòng 0')).toContain('- {{FILE_KET_QUA}} = content/.nhap/kiem-react-01.json');
    expect(prompt('Nhà tuyển dụng react-01 · vòng 0')).toContain('- {{FILE_KET_QUA}} = content/.nhap/cham-react-01.json');
    expect(prompt('Đối chiếu react-01 · vòng 0')).toContain('npm run d2 -- doi-chieu react-01 --vong 0');
    expect(prompt('Đối chiếu react-01 · vòng 0')).not.toContain('--vai');
    // Bài mới của vòng: tải trang nguồn trước rồi mới đối chiếu.
    const pDc = prompt('Đối chiếu react-01 · vòng 0');
    expect(pDc).toContain('npm run d2 -- tai-nguon react-01');
    expect(pDc.indexOf('tai-nguon react-01')).toBeLessThan(pDc.indexOf('doi-chieu react-01'));
    for (const g of goi.slice(0, 3)) expect(g.prompt, g.label).toContain('- {{NGAY}} = 2026-12-10');
    for (const g of goi) expect(g.opts.schema, g.label).toBeTruthy();
  });

  it('trượt vòng 0 (điểm 19), đạt vòng 1: báo cáo vòng trước được đưa cho người viết; vòng 1 truyền {{VONG}} = 1', async () => {
    const { kq, prompt } = await chay(['react-02'], (id, vong) =>
      vong === 0 ? [viet(id), kiem(id), cham(id, [4, 4, 4, 3, 2, 2])] : [viet(id), kiem(id), cham(id, [4, 4, 4, 4, 3, 3])],
    );
    expect(kq.ketQua[0]).toMatchObject({ trangThai: 'xong', soVongSua: 1, tongDiem: 22 });
    expect(prompt('Viết react-02 · vòng 1')).toContain('"phieuCham"');
    expect(prompt('Viết react-02 · vòng 1')).toContain('"kiemSuThat"');
    for (const l of ['Viết react-02 · vòng 1', 'Kiểm sự thật react-02 · vòng 1', 'Nhà tuyển dụng react-02 · vòng 1']) {
      expect(prompt(l), l).toContain('- {{VONG}} = 1');
      expect(prompt(l), l).toContain('- {{NGAY}} = 2026-12-10');
    }
  });

  it('chỉ một bên trượt: người viết vẫn nhận nội dung cả hai báo cáo', async () => {
    const { kq, prompt } = await chay(['react-03'], (id, vong) =>
      vong === 0
        ? [viet(id), kiem(id, 'DAT', { tomTat: 'MARKER-KIEM' }), cham(id, [4, 4, 4, 4, 2, 2], [], { marker: 'MARKER-CHAM' })]
        : [viet(id), kiem(id), cham(id, [4, 4, 4, 4, 3, 3])],
    );
    expect(kq.ketQua[0]).toMatchObject({ trangThai: 'xong', soVongSua: 1 });
    const p = prompt('Viết react-03 · vòng 1');
    expect(p).toContain('MARKER-KIEM');
    expect(p).toContain('MARKER-CHAM');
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

  it('trượt cả 3 lần viết thì dừng: tối đa 2 vòng sửa, 12 agent (mỗi vòng 4)', async () => {
    const { kq, goi } = await chay(['b-01'], (id) => [viet(id), kiem(id, 'THIEU_NGUON'), cham(id, [4, 4, 4, 4, 4, 4])]);
    expect(kq.ketQua[0].trangThai).toBe('can-nguoi-quyet');
    expect(goi).toHaveLength(12);
  });

  it('bài nộp chưa qua kiem-cau thì không gọi hai vai kiểm, tính là một vòng', async () => {
    const { kq, nhan } = await chay(['c-01'], (id, vong) =>
      vong === 0 ? [viet(id, false), null, null] : [viet(id), kiem(id), cham(id, [4, 4, 3, 3, 3, 3])],
    );
    expect(kq.ketQua[0]).toMatchObject({ trangThai: 'xong', soVongSua: 1 });
    expect(nhan[1]).toBe('Viết c-01 · vòng 1');
  });

  it('trượt kiem-cau sau khi hai vai kiểm đã trượt: vẫn giữ cả hai báo cáo vòng trước', async () => {
    const { kq, prompt } = await chay(['c-02'], (id, vong) => {
      if (vong === 0) return [viet(id), kiem(id, 'SAI', { tomTat: 'MARKER-KIEM-0' }), cham(id, [4, 4, 4, 4, 2, 2], [], { marker: 'MARKER-CHAM-0' })];
      if (vong === 1) return [viet(id, false), null, null];
      return [viet(id), kiem(id), cham(id, [4, 4, 3, 3, 3, 3])];
    });
    expect(kq.ketQua[0]).toMatchObject({ trangThai: 'xong', soVongSua: 2 });
    const p = prompt('Viết c-02 · vòng 2');
    expect(p).toContain('"kiemCau"');
    expect(p).toContain('"kiemSuThatTruoc"');
    expect(p).toContain('"phieuChamTruoc"');
    expect(p).toContain('MARKER-KIEM-0');
    expect(p).toContain('MARKER-CHAM-0');
  });

  it('phiếu chấm có trích dẫn không có trong bài: chấm lại một lần, chỉ gọi lại vai đó', async () => {
    const { kq, nhan, prompt } = await chay(['d-01'], (id, vong, lai) => [
      viet(id),
      kiem(id),
      cham(id, [4, 4, 3, 3, 3, 3]),
      lai ? DC_SACH : { kiem: [], cham: ['tieuChi 2 canCu[0] không có nguyên văn trong bài: "bịa"'] },
    ]);
    expect(kq.ketQua[0]).toMatchObject({ trangThai: 'xong', soVongSua: 0 });
    expect(nhan).toEqual([
      'Viết d-01 · vòng 0',
      'Kiểm sự thật d-01 · vòng 0',
      'Nhà tuyển dụng d-01 · vòng 0',
      'Đối chiếu d-01 · vòng 0',
      'Nhà tuyển dụng d-01 · vòng 0 · lại',
      'Đối chiếu d-01 · vòng 0 · lại',
    ]);
    expect(prompt('Nhà tuyển dụng d-01 · vòng 0 · lại')).toContain('tieuChi 2 canCu[0] không có nguyên văn trong bài');
    // Bài không đổi giữa hai lượt đối chiếu của cùng vòng: không tải lại trang nguồn.
    expect(prompt('Đối chiếu d-01 · vòng 0 · lại')).not.toContain('tai-nguon');
  });

  it('chấm lại vẫn không hợp lệ thì can-nguoi-quyet ngay, không viết lại', async () => {
    const { kq, nhan } = await chay(['d-02'], (id) => [viet(id), kiem(id), cham(id, [4, 4, 3, 3, 3, 3]), { kiem: [], cham: ['coDo 1 trichBai không có nguyên văn trong bài: "x"'] }]);
    expect(kq.ketQua[0]).toMatchObject({ trangThai: 'can-nguoi-quyet', soVongSua: 0 });
    expect(kq.ketQua[0].lyDo).toContain('không hợp lệ');
    expect(nhan.filter((l) => l.startsWith('Viết'))).toHaveLength(1);
  });

  it('báo cáo kiểm thiếu khẳng định cho một đoạn có {eN} (quy tắc theo đoạn): kiểm lại với lỗi nêu đoạn', async () => {
    const { nhan, prompt, kq } = await chay(['e-03'], (id, _v, lai) => [viet(id), kiem(id, 'DAT', { bangChung: lai ? ['e1'] : [] }), cham(id, [4, 4, 3, 3, 3, 3])]);
    expect(nhan).toContain('Kiểm sự thật e-03 · vòng 0 · lại');
    expect(prompt('Kiểm sự thật e-03 · vòng 0 · lại')).toContain('đoạn có bằng chứng thiếu khẳng định cho e1');
    expect(kq.ketQua[0].trangThai).toBe('xong');
  });

  it('báo cáo kiểm thiếu bằng chứng (đối chiếu báo) hoặc DAT với nguồn mà trichNguon rỗng: kiểm lại', async () => {
    const r1 = await chay(['e-01'], (id, _v, lai) => [viet(id), kiem(id), cham(id, [4, 4, 3, 3, 3, 3]), lai ? DC_SACH : { kiem: ['bangChungDaKiem thiếu e2'], cham: [] }]);
    expect(r1.nhan).toContain('Kiểm sự thật e-01 · vòng 0 · lại');
    expect(r1.nhan).not.toContain('Nhà tuyển dụng e-01 · vòng 0 · lại');
    expect(r1.prompt('Kiểm sự thật e-01 · vòng 0 · lại')).toContain('bangChungDaKiem thiếu e2');
    expect(r1.kq.ketQua[0].trangThai).toBe('xong');

    const r2 = await chay(['e-02'], (id, _v, lai) => [viet(id), kiem(id, 'DAT', { trichNguon: lai ? 'x' : '' }), cham(id, [4, 4, 3, 3, 3, 3])]);
    expect(r2.prompt('Kiểm sự thật e-02 · vòng 0 · lại')).toContain('trichNguon rỗng');
    expect(r2.kq.ketQua[0].trangThai).toBe('xong');
  });

  it('điểm tiêu chí 5 phải khớp số câu hỏi dồn trả lời được', async () => {
    // 3/3 mà chỉ 3 điểm; 2/3 mà 4 điểm; 1/3 mà 3 điểm: đều phải chấm lại.
    for (const [diem5, traLoi] of [[3, 3], [4, 2], [3, 1]]) {
      const { nhan, prompt } = await chay(['f-01'], (id, _v, lai) => [
        viet(id),
        kiem(id),
        lai ? cham(id, [4, 4, 4, 4, 4, 4]) : cham(id, [4, 4, 4, 4, diem5, 4], [], { traLoi }),
      ]);
      expect(nhan, `${diem5} điểm, ${traLoi}/3`).toContain('Nhà tuyển dụng f-01 · vòng 0 · lại');
      expect(prompt('Nhà tuyển dụng f-01 · vòng 0 · lại')).toContain('tiêu chí 5');
    }
  });

  it('agent đối chiếu không trả kết quả thì câu là lỗi; chưa ghi file kết quả thì kiểm/chấm lại', async () => {
    const r1 = await chay(['g-01'], (id) => [viet(id), kiem(id), cham(id, [4, 4, 3, 3, 3, 3]), null]);
    expect(r1.kq.ketQua[0]).toMatchObject({ trangThai: 'loi' });
    const r2 = await chay(['g-02'], (id, _v, lai) => [viet(id), lai ? kiem(id) : null, cham(id, [4, 4, 3, 3, 3, 3])]);
    expect(r2.prompt('Kiểm sự thật g-02 · vòng 0 · lại')).toContain('chưa có báo cáo kiểm sự thật');
    expect(r2.kq.ketQua[0].trangThai).toBe('xong');
  });

  it('vòng 1: agent Đối chiếu chạy với --vong 1', async () => {
    const { prompt } = await chay(['i-01'], (id, vong) => [viet(id), kiem(id), vong === 0 ? cham(id, [4, 4, 4, 3, 2, 2]) : cham(id, [4, 4, 4, 4, 4, 4])]);
    expect(prompt('Đối chiếu i-01 · vòng 1')).toContain('npm run d2 -- doi-chieu i-01 --vong 1');
  });

  it('dòng đối chiếu không parse được: đọc lại một lần; vẫn hỏng thì can-nguoi-quyet', async () => {
    const r1 = await chay(['j-01'], (id) => [viet(id), kiem(id), cham(id, [4, 4, 3, 3, 3, 3]), { dong: 'rác {không phải json' }]);
    expect(r1.nhan).toEqual([
      'Viết j-01 · vòng 0',
      'Kiểm sự thật j-01 · vòng 0',
      'Nhà tuyển dụng j-01 · vòng 0',
      'Đối chiếu j-01 · vòng 0',
      'Đối chiếu j-01 · vòng 0 · đọc lại',
    ]);
    expect(r1.kq.ketQua[0]).toMatchObject({ trangThai: 'xong', soVongSua: 0 });

    // JSON hợp lệ nhưng sai cấu trúc cũng là hỏng.
    const r2 = await chay(['j-02'], (id) => [viet(id), kiem(id), cham(id, [4, 4, 3, 3, 3, 3]), { dong: 'rác', dongDocLai: '{"kiemDat":true,"chamDat":true}' }]);
    expect(r2.kq.ketQua[0]).toMatchObject({ trangThai: 'can-nguoi-quyet', soVongSua: 0 });
    expect(r2.kq.ketQua[0].lyDo).toContain('đối chiếu');
    expect(r2.nhan.filter((l) => l.startsWith('Viết'))).toHaveLength(1);
  });

  it('phán quyết lấy từ agent Đối chiếu (file trên đĩa), không từ object vai kiểm/chấm trả về', async () => {
    // Object trả về đạt, nhưng phán quyết tính từ file là trượt → viết lại; tổng điểm cũng lấy từ phán quyết.
    const r1 = await chay(['h-01'], (id, vong) => [viet(id), kiem(id), cham(id, [4, 4, 4, 4, 4, 4]), vong === 0 ? { ghiDe: { chamDat: false } } : { ghiDe: { tongDiem: 23 } }]);
    expect(r1.kq.ketQua[0]).toMatchObject({ trangThai: 'xong', soVongSua: 1, tongDiem: 23 });
    // Object trả về trượt (khẳng định SAI), nhưng phán quyết từ file là đạt → xong.
    const r2 = await chay(['h-02'], (id) => [viet(id), kiem(id, 'SAI'), cham(id, [4, 4, 3, 3, 3, 3]), { ghiDe: { kiemDat: true } }]);
    expect(r2.kq.ketQua[0]).toMatchObject({ trangThai: 'xong', soVongSua: 0 });
  });

  it('kịch bản không tự định nghĩa ngưỡng đạt (chỉ có ở scripts/d2/doi-chieu.ts)', () => {
    expect(src).not.toMatch(/>=\s*20|<\s*3\b|>=\s*3\b/);
    expect(src).not.toMatch(/ketQua\s*!==?\s*'DAT'/);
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
