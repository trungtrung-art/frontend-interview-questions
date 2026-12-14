// Repro sec-03: React tự escape tới đâu, cửa thoát nào lọt, và DOMPurify xử lý ra sao.
// Chạy: cd content/repro/sec-03 && node run.mjs
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import createDOMPurify from 'dompurify';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const reactVersion = require('react/package.json').version;
console.log(`React ${reactVersion}, Node ${process.version}`);

const payload = '<img src=x onerror=alert(1)>';
let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) pass++;
  else fail++;
  console.log(`${cond ? 'OK  ' : 'SAI '} ${name}\n      ${detail}`);
}

// 1. Giá trị nhúng trong JSX thành chữ
const text = renderToString(h('div', null, payload));
check('JSX text: payload thành chữ', !text.includes('<img'), text);

// 2. Thuộc tính: không thoát ra khỏi ngoặc kép
const attr = renderToString(h('div', { title: '" onmouseover="x' }));
check('Thuộc tính title: không thoát khỏi ngoặc kép', attr.includes('&quot; onmouseover=&quot;x'), attr);

// 3. href javascript: bị React thay thế, kể cả viết hoa và có khoảng trắng đầu
for (const url of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)']) {
  const out = renderToString(h('a', { href: url }, 'x'));
  check(`href ${JSON.stringify(url)}: bị chặn`, !out.includes('alert(1)') && out.includes('React has blocked a javascript: URL'), out);
}

// 4. href data: KHÔNG bị chặn
const dataUrl = 'data:text/html,<script>alert(1)</script>';
const dataOut = renderToString(h('a', { href: dataUrl }, 'x'));
check('href data:text/html: React giữ nguyên (không chặn)', dataOut.includes('data:text/html'), dataOut);

// 5. dangerouslySetInnerHTML: nguyên văn
const raw = renderToString(h('div', { dangerouslySetInnerHTML: { __html: payload } }));
check('dangerouslySetInnerHTML: payload lọt nguyên văn', raw.includes(payload), raw);

// 6. DOMPurify với allowlist hẹp
const { window } = new JSDOM('');
const DOMPurify = createDOMPurify(window);
console.log(`DOMPurify ${DOMPurify.version}`);
const cfg = {
  ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'a', 'p', 'ul', 'ol', 'li', 'br'],
  ALLOWED_ATTR: ['href'],
};
const vectors = [
  '<img src=x onerror=alert(1)>',
  '<a href="javascript:alert(1)">x</a>',
  '<a href="data:text/html,<script>alert(1)</script>">x</a>',
  '<svg><script>alert(1)</script></svg>',
  '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  '<p onclick="alert(1)">ok</p>',
  '<b>giữ</b> <a href="https://example.com">link</a>',
];
for (const v of vectors) {
  const clean = DOMPurify.sanitize(v, cfg);
  const danger = /onerror|onclick|javascript:|data:text|<script|<svg|<iframe|<img/i.test(clean);
  check(`DOMPurify: ${v}`, !danger, `=> ${clean}`);
}

// 7. Sửa chuỗi SAU khi sanitize làm mất tác dụng
const userHtml = '<p>&lt;img src=x onerror=alert(1)&gt;</p>';
const cleaned = DOMPurify.sanitize(userHtml, cfg);
const postProcessed = cleaned.replaceAll('&lt;', '<').replaceAll('&gt;', '>'); // "giải mã entity cho đẹp"
const div = window.document.createElement('div');
div.innerHTML = postProcessed;
const img = div.querySelector('img');
check(
  'Sửa sau sanitize: sinh lại thẻ img có onerror',
  img !== null && img.getAttribute('onerror') === 'alert(1)',
  `sanitize => ${cleaned} ; sau replace => ${postProcessed}`,
);

// 8. Kiểm URL bằng new URL + allowlist scheme
function safeHref(value) {
  try {
    const u = new URL(value, 'https://shop.example');
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}
const urlCases = [
  ['javascript:alert(1)', null],
  [' JaVaScRiPt:alert(1)', null],
  ['data:text/html,<script>alert(1)</script>', null],
  ['https://example.com/a', 'https://example.com/a'],
  ['/san-pham/1', 'https://shop.example/san-pham/1'],
];
for (const [input, expected] of urlCases) {
  const got = safeHref(input);
  check(`safeHref(${JSON.stringify(input)})`, got === expected, `=> ${got}`);
}

console.log(`\nTổng: ${pass} OK, ${fail} SAI`);
process.exit(fail === 0 ? 0 : 1);
