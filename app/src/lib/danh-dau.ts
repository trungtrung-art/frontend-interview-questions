import { createElement, Fragment, type ReactNode } from 'react';
import { boDau } from '../../../shared/normalize';

/** Từ khóa để tô: bỏ dấu, chữ thường, từ 2 ký tự trở lên, không trùng. */
export function tuKhoa(q: string): string[] {
  return [
    ...new Set(
      boDau(q)
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length >= 2),
    ),
  ];
}

const DAU_TO_HOP = /\p{M}/u;

/** Chuỗi đã chuẩn hóa (bỏ dấu, chữ thường) kèm vị trí ký tự gốc của từng ký tự chuẩn hóa. */
function chuanHoa(s: string): { chuan: string; goc: number[] } {
  let chuan = '';
  const goc: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = boDau(s[i]).toLowerCase();
    for (let j = 0; j < c.length; j++) {
      chuan += c[j];
      goc.push(i);
    }
  }
  return { chuan, goc };
}

/**
 * Bọc các đoạn khớp từ khóa trong <mark>, không phân biệt dấu và hoa thường (spec D1 mục 6.3).
 * Chỉ đụng tới text node nên thẻ có sẵn trong HTML (ví dụ <code>) được giữ nguyên.
 * Chữ người dùng gõ không bao giờ thành HTML: <mark> tạo bằng createElement, nội dung gán qua textContent.
 */
function danhDauFragment(html: string, tus: string[]): DocumentFragment {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);

  for (const node of nodes) {
    const s = node.data;
    const { chuan, goc } = chuanHoa(s);
    const khoang: [number, number][] = [];
    for (const t of tus) {
      for (let i = chuan.indexOf(t); i !== -1; i = chuan.indexOf(t, i + 1)) {
        let cuoi = goc[i + t.length - 1] + 1;
        // Chuỗi NFD: dấu tổ hợp đứng ngay sau ký tự cuối thuộc về ký tự đó, phải nằm trong <mark>.
        while (cuoi < s.length && DAU_TO_HOP.test(s[cuoi])) cuoi++;
        khoang.push([goc[i], cuoi]);
      }
    }
    if (khoang.length === 0) continue;
    khoang.sort((a, b) => a[0] - b[0]);
    const gop: [number, number][] = [];
    for (const [a, b] of khoang) {
      const cuoi = gop[gop.length - 1];
      if (cuoi && a <= cuoi[1]) cuoi[1] = Math.max(cuoi[1], b);
      else gop.push([a, b]);
    }
    const frag = document.createDocumentFragment();
    let viTri = 0;
    for (const [a, b] of gop) {
      if (a > viTri) frag.append(s.slice(viTri, a));
      const mark = document.createElement('mark');
      mark.textContent = s.slice(a, b);
      frag.append(mark);
      viTri = b;
    }
    if (viTri < s.length) frag.append(s.slice(viTri));
    node.replaceWith(frag);
  }
  return tpl.content;
}

/** Thẻ được giữ khi dựng React node. Thẻ khác bị bỏ, chỉ giữ phần con; script và style bỏ cả nội dung. */
const THE_CHO_PHEP = new Set(['code', 'em', 'strong', 'b', 'i', 'mark', 'kbd', 'sub', 'sup', 'span', 'br']);
const THE_BO_HAN = new Set(['script', 'style']);

/** Đổi cây DOM thành React node theo danh sách thẻ cho phép; chỉ giữ thuộc tính class và lang. */
function sangReact(node: Node, key: number): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent;
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (THE_BO_HAN.has(tag)) return null;
  const con = Array.from(el.childNodes, sangReact);
  if (!THE_CHO_PHEP.has(tag)) return createElement(Fragment, { key }, ...con);
  return createElement(
    tag,
    { key, className: el.getAttribute('class') ?? undefined, lang: el.getAttribute('lang') ?? undefined },
    ...con,
  );
}

/**
 * Tô từ khớp và trả về React node, để trang hiển thị mà không cần dangerouslySetInnerHTML.
 * Từ khóa rỗng vẫn đi qua cùng đường dựng để kết quả luôn là React node.
 */
export function danhDauNode(html: string, q: string): ReactNode {
  return Array.from(danhDauFragment(html, tuKhoa(q)).childNodes, sangReact);
}
