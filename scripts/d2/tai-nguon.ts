import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { listQuestionFiles } from '../content/build';
import { parseQuestion } from '../content/parse-question';

/**
 * `npm run d2 -- tai-nguon <id>`: tải mọi `url` của bằng chứng `nguon` trong câu về `content/.nhap/nguon/<id>/<eN>.txt`
 * (văn bản đã bỏ HTML và chuẩn hóa), để `doi-chieu` kiểm `trichNguon` có thật trên trang. Ghi `_ket-qua.json`.
 * Ký tự đặc biệt dựng bằng String.fromCharCode, không gõ thẳng hay viết escape trong mã nguồn.
 */

const C = (...ma: number[]) => ma.map((n) => String.fromCharCode(n)).join('');
const NHAY_DON = new RegExp(`[${C(0x2018, 0x2019, 0x201a, 0x201b, 0x2032)}]`, 'g');
const NHAY_KEP = new RegExp(`[${C(0x201c, 0x201d, 0x201e, 0x201f, 0x2033)}]`, 'g');
const GACH = new RegExp(`[${C(0x2010, 0x2011, 0x2012, 0x2013, 0x2014, 0x2015, 0x2212)}]`, 'g');

/** Chuẩn hóa dùng chung cho trang đã tải và cho `trichNguon`: NFC, nháy cong → thẳng, dash → `-`, gộp khoảng trắng. */
export function chuanHoaNguon(s: string): string {
  return s.normalize('NFC').replace(NHAY_DON, "'").replace(NHAY_KEP, '"').replace(GACH, '-').replace(/\s+/g, ' ').trim();
}

const ENTITY: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  lsquo: C(0x2018), rsquo: C(0x2019), ldquo: C(0x201c), rdquo: C(0x201d),
  ndash: C(0x2013), mdash: C(0x2014), hellip: C(0x2026), middot: C(0xb7), copy: C(0xa9), times: C(0xd7), rarr: C(0x2192),
};

function giaiMaEntity(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const ma = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(ma) && ma > 0 && ma <= 0x10ffff ? String.fromCodePoint(ma) : m;
    }
    return ENTITY[e.toLowerCase()] ?? m;
  });
}

const THE_INLINE = 'a|abbr|b|bdi|bdo|cite|code|data|dfn|em|i|kbd|mark|q|s|samp|small|span|strong|sub|sup|time|u|var|wbr';

/**
 * Văn bản đọc được của một trang HTML: bỏ script/style/comment, bỏ khung trang (nav, header, footer, aside, phần tử
 * role navigation/banner/contentinfo) để chữ điều hướng không thành "trích nguồn", bỏ thẻ (thẻ inline không chèn
 * khoảng trắng), giải mã entity, chuẩn hóa.
 */
export function vanBanTuHtml(html: string): string {
  const t = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<([a-z][a-z0-9]*)\b[^>]*\brole\s*=\s*["']?(?:navigation|banner|contentinfo)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(new RegExp(`</?(?:${THE_INLINE})\\b[^>]*>`, 'gi'), '')
    .replace(/<[^>]+>/g, ' ');
  return chuanHoaNguon(giaiMaEntity(t));
}

export type LayTrang = (url: string) => Promise<{ ok: boolean; status: number; contentType: string; text: string }>;

/** Lấy trang thật bằng fetch của Node (theo redirect, hết giờ sau 30 giây). */
export const layTrangMang: LayTrang = async (url) => {
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(30_000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; tai-nguon)' } });
  return { ok: res.ok, status: res.status, contentType: res.headers.get('content-type') ?? '', text: await res.text() };
};

/** Dưới ngưỡng này coi như không kiểm được (nghi trang dựng bằng JS). */
export const KY_TU_TOI_THIEU = 500;

export type KetQuaTai = Record<string, { ok: true; url: string; kyTu: number } | { ok: false; url: string; lyDo: string }>;

const thuMucNguon = (contentDir: string, id: string) => join(contentDir, '.nhap', 'nguon', id);

function nguonCuaCau(contentDir: string, id: string): { id: string; url: string }[] {
  const file = listQuestionFiles(contentDir).find((f) => f.endsWith(`/${id}.md`));
  if (!file) throw new Error(`Không thấy file câu ${id} trong ${join(contentDir, 'cau-hoi')}`);
  const { question } = parseQuestion(file, readFileSync(join(contentDir, file), 'utf8'));
  const block = question.blocks['bang-chung'];
  if (!block) return [];
  const data: unknown = parseYaml(block.content);
  if (!Array.isArray(data)) return [];
  return (data as { id?: unknown; loai?: unknown; url?: unknown }[])
    .filter((x) => x?.loai === 'nguon' && typeof x.id === 'string' && typeof x.url === 'string')
    .map((x) => ({ id: x.id as string, url: x.url as string }));
}

/** Tải lại toàn bộ (xóa kết quả lần trước). Không ném vì lỗi mạng: lỗi ghi vào kết quả. */
export async function taiNguon(contentDir: string, id: string, layTrang: LayTrang = layTrangMang): Promise<KetQuaTai> {
  const nguon = nguonCuaCau(contentDir, id);
  const dir = thuMucNguon(contentDir, id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const kq: KetQuaTai = {};
  for (const { id: e, url } of nguon) {
    try {
      const r = await layTrang(url);
      if (!r.ok) {
        kq[e] = { ok: false, url, lyDo: `HTTP ${r.status}` };
        continue;
      }
      const vanBan = /html|xml/i.test(r.contentType) || /^\s*</.test(r.text) ? vanBanTuHtml(r.text) : chuanHoaNguon(r.text);
      if (vanBan.length < KY_TU_TOI_THIEU) {
        kq[e] = { ok: false, url, lyDo: `nội dung quá ngắn (${vanBan.length} ký tự), nghi trang dựng bằng JS` };
        continue;
      }
      writeFileSync(join(dir, `${e}.txt`), vanBan + '\n');
      kq[e] = { ok: true, url, kyTu: vanBan.length };
    } catch (err) {
      kq[e] = { ok: false, url, lyDo: String((err as Error)?.message ?? err) };
    }
  }
  writeFileSync(join(dir, '_ket-qua.json'), JSON.stringify(kq, null, 2) + '\n');
  return kq;
}

/** eN → văn bản trang đã tải được (chỉ các trang tải thành công). Chưa chạy tai-nguon thì rỗng. */
export function docTrangDaTai(contentDir: string, id: string): Map<string, string> {
  const dir = thuMucNguon(contentDir, id);
  const out = new Map<string, string>();
  const kqFile = join(dir, '_ket-qua.json');
  if (!existsSync(kqFile)) return out;
  const kq = JSON.parse(readFileSync(kqFile, 'utf8')) as KetQuaTai;
  for (const [e, r] of Object.entries(kq)) {
    const f = join(dir, `${e}.txt`);
    if (r.ok && existsSync(f)) out.set(e, readFileSync(f, 'utf8'));
  }
  return out;
}
