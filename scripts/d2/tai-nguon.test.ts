import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chuanHoaNguon, docTrangDaTai, taiNguon, vanBanTuHtml, type LayTrang } from './tai-nguon';

// Ký tự đặc biệt dựng bằng mã, không gõ thẳng (công cụ ghi file có thể đổi escape thành ký tự thật).
const C = (n: number) => String.fromCharCode(n);
const NHAY_TRAI = C(0x2018), NHAY_PHAI = C(0x2019), NHAY_KEP_TRAI = C(0x201c), NHAY_KEP_PHAI = C(0x201d);
const EN_DASH = C(0x2013), EM_DASH = C(0x2014), NBSP = C(0xa0);

const DAI = 'Nội dung đệm cho đủ dài. '.repeat(30);

describe('chuanHoaNguon', () => {
  it('nháy cong thành nháy thẳng, dash thành gạch nối, khoảng trắng gộp, NFC', () => {
    const s = `${NHAY_KEP_TRAI}React${NHAY_PHAI}s${NHAY_KEP_PHAI}  a${EN_DASH}b${EM_DASH}c${NBSP}d ${NHAY_TRAI}x${NHAY_PHAI} ` + 'Giả sử'.normalize('NFD');
    expect(chuanHoaNguon(s)).toBe(`"React's" a-b-c d 'x' Giả sử`);
  });
});

describe('vanBanTuHtml', () => {
  it('bỏ script, style, comment, thẻ; thẻ inline không chèn khoảng trắng; giải mã entity', () => {
    const html =
      '<html><head><style>p{color:red}</style><script>var a = "<p>giả</p>";</script></head><body>' +
      '<!-- chú thích --><p>You should only rely on <code>useMemo</code> as a <a href="#">performance</a> optimization.</p>' +
      '<p>React&#x27;s &amp; &lt;div&gt; &quot;x&quot; &#8212; &rsquo;y&nbsp;z&hellip;</p></body></html>';
    const t = vanBanTuHtml(html);
    expect(t).toContain('You should only rely on useMemo as a performance optimization.');
    expect(t).toContain(`React's & <div> "x" - 'y z…`);
    expect(t).not.toContain('color:red');
    expect(t).not.toContain('giả');
    expect(t).not.toContain('chú thích');
  });
});

describe('vanBanTuHtml: bỏ khung trang', () => {
  it('bỏ nội dung nav, header, footer, aside và phần tử role navigation/banner/contentinfo', () => {
    const html =
      '<body><header><a href="/">React</a> v19.3 Search</header><nav>Learn Reference Community Blog</nav>' +
      '<div role="navigation">Menu phụ</div><div class="x" role="banner">Biểu ngữ</div>' +
      '<main><h1>useEffect</h1><p>React will call your cleanup function before the Effect runs again.</p>' +
      '<aside>On this page</aside></main><div role="contentinfo">Bản quyền</div><footer>Copyright Meta</footer></body>';
    const t = vanBanTuHtml(html);
    expect(t).toContain('useEffect React will call your cleanup function before the Effect runs again.');
    for (const khung of ['Search', 'Learn Reference', 'Menu phụ', 'Biểu ngữ', 'On this page', 'Bản quyền', 'Copyright']) expect(t, khung).not.toContain(khung);
  });
});

describe('taiNguon', () => {
  const BAI = `---
id: react-01
mang: react
---

:::vi
# T
x {e1} {e2} {e3} {e4}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/a
- id: e2
  loai: nguon
  url: https://react.dev/ngan
- id: e3
  loai: nguon
  url: https://react.dev/404
- id: e4
  loai: chua-kiem
  ghi-chu: x
:::
`;
  function taoContent() {
    const dir = mkdtempSync(join(tmpdir(), 'tai-nguon-'));
    mkdirSync(join(dir, 'cau-hoi', 'react'), { recursive: true });
    writeFileSync(join(dir, 'cau-hoi', 'react', 'react-01.md'), BAI);
    return dir;
  }
  const layGia: LayTrang = async (url) => {
    if (url.endsWith('/a')) return { ok: true, status: 200, contentType: 'text/html; charset=utf-8', text: `<p>Đúng ${NHAY_KEP_TRAI}trang${NHAY_KEP_PHAI} a.</p><p>${DAI}</p>` };
    if (url.endsWith('/ngan')) return { ok: true, status: 200, contentType: 'text/html', text: '<div id="root"></div>' };
    if (url.endsWith('/404')) return { ok: false, status: 404, contentType: 'text/html', text: 'not found' };
    throw new Error('không được gọi mạng thật');
  };

  it('tải mọi url của bằng chứng nguon, ghi <eN>.txt đã chuẩn hóa và _ket-qua.json', async () => {
    const dir = taoContent();
    const goi: string[] = [];
    const kq = await taiNguon(dir, 'react-01', async (u) => (goi.push(u), layGia(u)));
    expect(goi).toEqual(['https://react.dev/a', 'https://react.dev/ngan', 'https://react.dev/404']);
    const thuMuc = join(dir, '.nhap', 'nguon', 'react-01');
    expect(readFileSync(join(thuMuc, 'e1.txt'), 'utf8')).toContain('Đúng "trang" a.');
    expect(existsSync(join(thuMuc, 'e2.txt'))).toBe(false);
    expect(existsSync(join(thuMuc, 'e3.txt'))).toBe(false);
    expect(kq).toMatchObject({
      e1: { ok: true, url: 'https://react.dev/a' },
      e2: { ok: false, lyDo: expect.stringContaining('quá ngắn') },
      e3: { ok: false, lyDo: 'HTTP 404' },
    });
    expect(JSON.parse(readFileSync(join(thuMuc, '_ket-qua.json'), 'utf8'))).toEqual(kq);
  });

  it('lỗi mạng ghi lý do, không ném; chạy lại thì xóa file của lần trước', async () => {
    const dir = taoContent();
    await taiNguon(dir, 'react-01', layGia);
    const kq = await taiNguon(dir, 'react-01', async () => {
      throw new Error('ECONNRESET');
    });
    expect(kq.e1).toEqual({ ok: false, url: 'https://react.dev/a', lyDo: 'ECONNRESET' });
    expect(existsSync(join(dir, '.nhap', 'nguon', 'react-01', 'e1.txt'))).toBe(false);
  });

  it('docTrangDaTai trả văn bản các trang đã tải được', async () => {
    const dir = taoContent();
    expect(docTrangDaTai(dir, 'react-01').size).toBe(0);
    await taiNguon(dir, 'react-01', layGia);
    const trang = docTrangDaTai(dir, 'react-01');
    expect([...trang.keys()]).toEqual(['e1']);
    expect(trang.get('e1')).toContain('Đúng "trang" a.');
  });
});
