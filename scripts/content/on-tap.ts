import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Marked, type Token, type Tokens } from 'marked';
import type { MucOnTap, OnTapOut } from '../../shared/content-types';
import { boDau } from '../../shared/normalize';
import { htmlToText } from './generate';
import { lineAt } from './prose';
import { escapeHtml, renderCode } from './render';
import type { Area, ValidationError } from './types';

const RULE = 'on-tap';

/** Một trang ôn đã render: chỉ mục (vào on-tap.json), HTML và đoạn đầu của từng mục (cho tìm kiếm). */
export interface TrangOnTap {
  meta: OnTapOut;
  html: string;
  /** id mục → văn bản đoạn văn đầu tiên của mục. */
  doanDau: Record<string, string>;
}

export interface NguCanhOnTap {
  /** id các câu hỏi đang có, để kiểm link tới content/cau-hoi. */
  cauIds: ReadonlySet<string>;
  /** mang → id mọi heading của trang ôn đó, để kiểm link #mục và link chéo giữa các trang. */
  idTheoMang: ReadonlyMap<string, ReadonlySet<string>>;
}

/** Slug kiểu GitHub: chữ thường, bỏ dấu câu, khoảng trắng thành "-", giữ chữ có dấu. */
export function slugGithub(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
    .replace(/ /g, '-');
}

/** id ổn định (ASCII) của một heading hoặc một neo `#...`: slug GitHub rồi bỏ dấu tiếng Việt. */
export function idMuc(text: string): string {
  return boDau(slugGithub(text).normalize('NFC')).replace(/[^a-z0-9_-]/g, '');
}

/** Giống github-slugger: trùng thì thêm -1, -2… (tính trên id đã bỏ dấu). */
function taoBoId(): (goc: string) => string {
  const daDung = new Map<string, number>();
  return (goc) => {
    const base = goc || 'muc';
    let id = base;
    while (daDung.has(id)) {
      const n = daDung.get(base)! + 1;
      daDung.set(base, n);
      id = `${base}-${n}`;
    }
    daDung.set(id, 0);
    return id;
  };
}

function giaiMa(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function hashOnTap(mang: string, muc?: string): string {
  return `#/on-tap/${encodeURIComponent(mang)}${muc ? `?muc=${encodeURIComponent(muc)}` : ''}`;
}

/**
 * Đổi href trong trang ôn của `mang` thành href của app (router hash):
 * `#muc` → `#/on-tap/<mang>?muc=<id>`; `<x>.md`, `on-tap/<x>.md` → `#/on-tap/<x>`;
 * `../content/cau-hoi/<mang>/<id>.md` → `#/cau/<id>`; http(s), mailto giữ nguyên. Còn lại là lỗi.
 */
export function doiLink(href: string, mang: string, ctx: NguCanhOnTap): { href: string } | { loi: string } {
  if (/^(https?:|mailto:)/i.test(href)) return { href };
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) {
    return { loi: `Link "${href}" dùng giao thức không được phép (chỉ http, https, mailto)` };
  }
  const i = href.indexOf('#');
  const duongDan = (i === -1 ? href : href.slice(0, i)).replace(/\\/g, '/');
  const neo = i === -1 ? '' : giaiMa(href.slice(i + 1));

  const kiemNeo = (dich: string): { href: string } | { loi: string } => {
    if (!neo) return { href: hashOnTap(dich) };
    const id = idMuc(neo);
    if (!ctx.idTheoMang.get(dich)?.has(id)) {
      return { loi: `Link "${href}": trang ôn "${dich}" không có mục "#${neo}"` };
    }
    return { href: hashOnTap(dich, id) };
  };

  if (!duongDan) return kiemNeo(mang);

  const cau = /(?:^|\/)content\/cau-hoi\/[^/]+\/([^/]+)\.md$/.exec(duongDan);
  if (cau) {
    if (!ctx.cauIds.has(cau[1])) return { loi: `Link "${href}": không có câu hỏi id "${cau[1]}"` };
    return { href: `#/cau/${encodeURIComponent(cau[1])}` };
  }
  const trang = /^(?:\.\/)?(?:(?:\.\.\/)*on-tap\/)?([^/]+)\.md$/.exec(duongDan);
  if (trang) {
    if (!ctx.idTheoMang.has(trang[1])) return { loi: `Link "${href}": không có trang ôn on-tap/${trang[1]}.md` };
    return kiemNeo(trang[1]);
  }
  return {
    loi:
      `Link tương đối "${href}" không đổi được. Chỉ hỗ trợ #mục, <mang>.md, on-tap/<mang>.md ` +
      'và ../content/cau-hoi/<mang>/<id>.md',
  };
}

interface Heading {
  token: Tokens.Heading;
  id: string;
  /** HTML inline. */
  tieuDe: string;
}

export interface BanNhapOnTap {
  file: string;
  mang: string;
  md: string;
  tokens: Token[];
  headings: Heading[];
}

const inline = new Marked();

/** Bước 1: tách token và gán id cho mọi heading (cần trước khi đổi link, vì link có thể trỏ tới trang khác). */
export function phanTichOnTap(file: string, mang: string, raw: string): BanNhapOnTap {
  const md = raw.replace(/\r\n?/g, '\n');
  const marked = new Marked();
  const tokens = marked.lexer(md);
  const boId = taoBoId();
  const headings: Heading[] = [];
  marked.walkTokens(tokens, (t) => {
    if (t.type !== 'heading') return;
    const h = t as Tokens.Heading;
    const tieuDe = inline.parseInline(h.text, { async: false }) as string;
    // Bỏ thẻ mà không chèn khoảng trắng, giống textContent mà GitHub dùng để tạo slug.
    headings.push({ token: h, id: boId(idMuc(htmlToText(tieuDe.replace(/<[^>]+>/g, '')))), tieuDe });
  });
  return { file, mang, md, tokens, headings };
}

function catNgan(s: string, max = 300): string {
  if (s.length <= max) return s;
  const cat = s.slice(0, max);
  return `${cat.slice(0, Math.max(cat.lastIndexOf(' '), max - 20))}…`;
}

/** Bước 2: đổi link, kiểm HTML thô, render ra HTML (khối mermaid như câu hỏi) và lập mục lục. */
export function renderOnTap(
  b: BanNhapOnTap,
  area: Area,
  ctx: NguCanhOnTap,
): { trang: TrangOnTap; errors: ValidationError[] } {
  const errors: ValidationError[] = [];
  const dongCua = (raw: string) => {
    const i = b.md.indexOf(raw);
    return i === -1 ? undefined : lineAt(b.md, i, 1);
  };

  const marked = new Marked();
  marked.walkTokens(b.tokens, (t) => {
    if (t.type === 'link') {
      const l = t as Tokens.Link;
      const r = doiLink(l.href, b.mang, ctx);
      if ('loi' in r) errors.push({ file: b.file, line: dongCua(l.raw), rule: RULE, message: r.loi });
      else l.href = r.href;
    } else if (t.type === 'html') {
      const tag = /<\/?[A-Za-z][A-Za-z0-9-]*/.exec(t.raw)?.[0];
      if (tag) {
        errors.push({
          file: b.file,
          line: dongCua(t.raw),
          rule: 'html-tho',
          message: `Thẻ HTML "${tag}" trong văn xuôi sẽ thành phần tử thật — hãy đặt trong backtick, vd. \`<input>\``,
        });
      }
    }
  });

  const idCua = new Map<Tokens.Heading, string>(b.headings.map((h) => [h.token, h.id]));
  const render = new Marked({
    renderer: {
      code: renderCode,
      // An toàn: HTML thô (nếu lọt qua bước kiểm) chỉ hiện thành chữ.
      html: ({ text }) => escapeHtml(text),
      heading(token) {
        // # là tiêu đề trang, app tự hiện trong <h1>.
        if (token.depth === 1) return '';
        const id = idCua.get(token);
        return `<h${token.depth}${id ? ` id="${id}"` : ''}>${this.parser.parseInline(token.tokens)}</h${token.depth}>\n`;
      },
    },
  });
  const html = (render.parser(b.tokens) as string)
    // Bảng rộng cuộn ngang trong khung riêng, không làm tràn cả trang trên mobile.
    .replace(/<table>/g, '<div class="bang-cuon"><table>')
    .replace(/<\/table>/g, '</table></div>');

  const h1 = b.headings.find((h) => h.token.depth === 1);
  // "## Mục lục" viết tay trong file trùng với mục lục của app nên không đưa vào.
  const mucLuc: MucOnTap[] = b.headings
    .filter((h) => (h.token.depth === 2 || h.token.depth === 3) && h.id !== 'muc-luc')
    .map((h) => ({ cap: h.token.depth as 2 | 3, id: h.id, tieuDe: h.tieuDe }));

  const doanDau: Record<string, string> = {};
  let hienTai: string | undefined;
  for (const t of b.tokens) {
    if (t.type === 'heading') {
      const d = (t as Tokens.Heading).depth;
      if (d <= 3) hienTai = d >= 2 ? idCua.get(t as Tokens.Heading) : undefined;
    } else if (t.type === 'paragraph' && hienTai && !(hienTai in doanDau)) {
      doanDau[hienTai] = catNgan(
        htmlToText(inline.parseInline((t as Tokens.Paragraph).text, { async: false }) as string),
      );
    }
  }

  return {
    trang: {
      meta: { mang: b.mang, tieuDe: h1 ? h1.tieuDe : escapeHtml(area.vi), mucLuc },
      html,
      doanDau,
    },
    errors,
  };
}

/** Mọi file `.md` trực tiếp trong thư mục trang ôn, đã sắp xếp. */
export function listOnTapFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort();
}

/** Đọc + render mọi `on-tap/<mang>.md`. Tên file phải là id mảng trong mang.yaml. */
export function buildOnTap(
  dir: string,
  areas: Area[],
  cauIds: ReadonlySet<string>,
): { trang: TrangOnTap[]; errors: ValidationError[] } {
  const errors: ValidationError[] = [];
  const byId = new Map(areas.map((a) => [a.id, a]));
  const banNhap: BanNhapOnTap[] = [];
  for (const f of listOnTapFiles(dir)) {
    const mang = f.slice(0, -3);
    const file = `on-tap/${f}`;
    if (!byId.has(mang)) {
      errors.push({
        file,
        rule: RULE,
        message: `"${mang}" không phải id mảng trong mang.yaml. Đặt tên file là on-tap/<id mảng>.md, id hợp lệ: ${areas.map((a) => a.id).join(', ')}`,
      });
      continue;
    }
    banNhap.push(phanTichOnTap(file, mang, readFileSync(join(dir, f), 'utf8')));
  }

  const ctx: NguCanhOnTap = {
    cauIds,
    idTheoMang: new Map(banNhap.map((b) => [b.mang, new Set(b.headings.map((h) => h.id))])),
  };
  const trang: TrangOnTap[] = [];
  for (const b of banNhap) {
    const r = renderOnTap(b, byId.get(b.mang)!, ctx);
    errors.push(...r.errors);
    trang.push(r.trang);
  }
  const thuTu = (m: string) => byId.get(m)!['thu-tu'];
  trang.sort((a, b) => thuTu(a.meta.mang) - thuTu(b.meta.mang));
  return { trang, errors };
}
