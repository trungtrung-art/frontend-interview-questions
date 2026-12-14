// Repro sec-07: prototype pollution qua parser query lồng nhau và hàm merge đệ quy, cùng các cách chặn.
// Chạy: cd content/repro/sec-07 && node run.mjs
import { execFileSync } from 'node:child_process';

const loi = [];
const expect = (dk, msg) => { if (!dk) loi.push(msg); };
const KEYS = ['isAdmin', 'innerHTML', 'x'];
const clean = () => { for (const k of KEYS) delete Object.prototype[k]; };
const polluted = (k) => ({})[k] !== undefined;

// Hàm merge đệ quy "ngây thơ" kiểu hay gặp trong code tự viết.
function naiveMerge(target, source) {
  for (const key in source) {
    const v = source[key];
    if (v && typeof v === 'object') {
      if (!target[key]) target[key] = {};
      naiveMerge(target[key], v);
    } else {
      target[key] = v;
    }
  }
  return target;
}

// Merge chỉ chặn đúng chuỗi "__proto__".
function mergeBlockProtoOnly(target, source) {
  for (const key of Object.keys(source)) {
    if (key === '__proto__') continue;
    const v = source[key];
    if (v && typeof v === 'object') {
      if (!target[key]) target[key] = {};
      mergeBlockProtoOnly(target[key], v);
    } else {
      target[key] = v;
    }
  }
  return target;
}

// Merge an toàn: chỉ khóa riêng, chặn ba khóa đặc biệt, nhánh con tạo bằng Object.create(null).
const BLOCKED = new Set(['__proto__', 'constructor', 'prototype']);
function safeMerge(target, source) {
  for (const key of Object.keys(source)) {
    if (BLOCKED.has(key)) continue;
    const v = source[key];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      if (!Object.hasOwn(target, key)) target[key] = Object.create(null);
      safeMerge(target[key], v);
    } else {
      target[key] = v;
    }
  }
  return target;
}

// Parser query lồng nhau tối giản kiểu a[b][c]=v, giống các thư viện parse query có hỗ trợ bracket.
function parseNestedQuery(qs) {
  const out = {};
  for (const [rawKey, value] of new URLSearchParams(qs)) {
    const path = rawKey.replace(/\]/g, '').split('[');
    let cur = out;
    for (let i = 0; i < path.length - 1; i++) {
      if (!cur[path[i]]) cur[path[i]] = {};
      cur = cur[path[i]];
    }
    cur[path[path.length - 1]] = value;
  }
  return out;
}

// Widget đọc cấu hình tùy chọn: thuộc tính không có thì lấy mặc định. Đây là gadget.
function renderNote(opts) {
  return opts.innerHTML ?? '';
}

// --- A. JSON.parse và object literal ---
const fromJson = JSON.parse('{"__proto__": {"isAdmin": true}}');
const literal = { __proto__: { isAdmin: true } };
console.log(`[A] JSON.parse: Object.keys = ${JSON.stringify(Object.keys(fromJson))}, khóa riêng __proto__ = ${Object.hasOwn(fromJson, '__proto__')}, ({}).isAdmin = ${({}).isAdmin}`);
console.log(`[A] object literal: Object.keys = ${JSON.stringify(Object.keys(literal))}, literal.isAdmin (kế thừa) = ${literal.isAdmin}, ({}).isAdmin = ${({}).isAdmin}`);
expect(Object.hasOwn(fromJson, '__proto__') && !polluted('isAdmin'), 'A: JSON.parse phải tạo khóa riêng __proto__ mà không ô nhiễm');
expect(Object.keys(literal).length === 0, 'A: object literal phải đặt prototype, không tạo khóa riêng');

// --- B. JSON.parse rồi naiveMerge ---
naiveMerge({}, fromJson);
const bPolluted = ({}).isAdmin;
console.log(`[B] naiveMerge(config, JSON.parse(payload)): ({}).isAdmin = ${bPolluted}`);
expect(bPolluted === true, 'B: naiveMerge phải ô nhiễm Object.prototype');
clean();

// --- C. Query lồng nhau rồi merge vào cấu hình mặc định, gặp gadget ---
const qs = '__proto__[innerHTML]=<img src=x onerror=alert(1)>';
parseNestedQuery(qs);
const sauParse = ({}).innerHTML;
const noteOpts = { color: 'yellow' }; // widget không đặt innerHTML
const c1 = renderNote(noteOpts);
console.log(`[C] ?${qs} chỉ qua parser lồng nhau, chưa merge: ({}).innerHTML = ${JSON.stringify(sauParse)}; widget render = ${JSON.stringify(c1)}`);
expect(sauParse !== undefined, 'C: parser lồng nhau tự ô nhiễm khi đi theo đường dẫn __proto__');
expect(c1.includes('onerror'), 'C: gadget phải đọc innerHTML kế thừa');
clean();
const c2 = renderNote(noteOpts);
console.log(`[C] sau khi dọn prototype: widget render = ${JSON.stringify(c2)}`);

// --- D. URLSearchParams phẳng ---
const flat = Object.fromEntries(new URLSearchParams(qs));
naiveMerge({}, flat);
console.log(`[D] URLSearchParams + Object.fromEntries: khóa = ${JSON.stringify(Object.keys(flat))}, ({}).innerHTML = ${({}).innerHTML}`);
expect(!polluted('innerHTML'), 'D: URLSearchParams phẳng không được ô nhiễm');
clean();

// --- E. Spread và structuredClone ---
const spread = { ...fromJson };
const cloned = structuredClone(fromJson);
console.log(`[E] spread: khóa riêng __proto__ = ${Object.hasOwn(spread, '__proto__')}; structuredClone: khóa riêng __proto__ = ${Object.hasOwn(cloned, '__proto__')}; ({}).isAdmin = ${({}).isAdmin}`);
expect(!polluted('isAdmin'), 'E: spread và structuredClone không được ô nhiễm');

// --- F. Chỉ chặn __proto__: constructor.prototype vẫn lọt ---
const viaCtor = JSON.parse('{"constructor": {"prototype": {"isAdmin": true}}}');
mergeBlockProtoOnly({}, fromJson);
const f1 = ({}).isAdmin;
mergeBlockProtoOnly({}, viaCtor);
const f2 = ({}).isAdmin;
console.log(`[F] merge chỉ chặn "__proto__": payload __proto__ -> ({}).isAdmin = ${f1}; payload constructor.prototype -> ({}).isAdmin = ${f2}`);
expect(f1 === undefined && f2 === true, 'F: chặn mỗi __proto__ phải để lọt constructor.prototype');
clean();

// --- G. Lọc chuỗi một lần ---
const tricky = '__pro__proto__to__[innerHTML]=x'.replace('__proto__', '');
naiveMerge({}, parseNestedQuery(tricky));
console.log(`[G] xóa chuỗi "__proto__" một lần: khóa còn lại = ${JSON.stringify(tricky.split('=')[0])}, ({}).innerHTML = ${JSON.stringify(({}).innerHTML)}`);
expect(({}).innerHTML === 'x', 'G: lọc một lần phải để lọt __pro__proto__to__');
clean();

// --- H. safeMerge ---
const target = Object.create(null);
safeMerge(target, fromJson);
safeMerge(target, viaCtor);
safeMerge(target, JSON.parse('{"__proto__": {"innerHTML": "<img src=x onerror=alert(1)>"}}'));
safeMerge(target, JSON.parse('{"filters": {"price": {"max": 100}}}'));
console.log(`[H] safeMerge với cả ba payload: ({}).isAdmin = ${({}).isAdmin}, ({}).innerHTML = ${({}).innerHTML}; khóa giữ lại = ${JSON.stringify(Object.keys(target))}, filters.price.max = ${target.filters.price.max}`);
expect(!polluted('isAdmin') && !polluted('innerHTML'), 'H: safeMerge không được ô nhiễm');
expect(target.filters.price.max === 100, 'H: safeMerge vẫn phải merge dữ liệu hợp lệ');

// --- I. Object.freeze(Object.prototype), chạy trong process con ---
const childCode = (mode) => `
${naiveMerge.toString()}
Object.freeze(Object.prototype);
let r;
try { naiveMerge({}, JSON.parse('{"__proto__": {"isAdmin": true}}')); r = 'không lỗi'; } catch (e) { r = e.constructor.name; }
let t;
const o = {};
try { o.toString = () => 'tuy-bien'; t = String(o); } catch (e) { t = e.constructor.name; }
console.log(JSON.stringify({ mode: '${mode}', merge: r, isAdmin: ({}).isAdmin, toString: t }));
`;
const sloppy = JSON.parse(execFileSync(process.execPath, ['-e', childCode('sloppy')]).toString());
const strict = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', childCode('ESM, strict')]).toString());
console.log(`[I] freeze Object.prototype, script thường (sloppy): merge ${sloppy.merge}, ({}).isAdmin = ${sloppy.isAdmin}; ES module (strict): merge ném ${strict.merge}, ({}).isAdmin = ${strict.isAdmin}`);
expect(sloppy.isAdmin === undefined && strict.isAdmin === undefined, 'I: freeze phải chặn ô nhiễm');
expect(strict.merge === 'TypeError', 'I: ở strict mode, ghi vào prototype đã freeze phải ném TypeError');
console.log(`[I] code hợp lệ gán o.toString = ... cho một object thường sau khi freeze: sloppy -> ${sloppy.toString === '[object Object]' ? 'lặng lẽ không gán, String(o) = "[object Object]"' : sloppy.toString}; strict -> ${strict.toString === 'TypeError' ? 'ném TypeError' : strict.toString}`);
expect(sloppy.toString === '[object Object]' && strict.toString === 'TypeError', 'I: sau freeze, gán toString cho object thường phải thất bại (sloppy im lặng, strict ném TypeError)');

// --- J. node --disable-proto=delete ---
const jCode = `
${naiveMerge.toString()}
const a = ({}).__proto__;
naiveMerge({}, JSON.parse('{"__proto__": {"isAdmin": true}}'));
const b = ({}).isAdmin;
naiveMerge({}, JSON.parse('{"constructor": {"prototype": {"isAdmin": true}}}'));
console.log(JSON.stringify({ proto: String(a), viaProto: b, viaCtor: ({}).isAdmin }));
`;
const j = JSON.parse(execFileSync(process.execPath, ['--disable-proto=delete', '-e', jCode]).toString());
console.log(`[J] --disable-proto=delete: ({}).__proto__ = ${j.proto}; payload __proto__ -> isAdmin = ${j.viaProto}; payload constructor.prototype -> isAdmin = ${j.viaCtor}`);
expect(j.proto === 'undefined' && j.viaProto === undefined && j.viaCtor === true, 'J: --disable-proto=delete chặn __proto__ nhưng không chặn constructor.prototype');

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log('✓ Repro sec-07 đạt kỳ vọng: JSON.parse chỉ tạo khóa riêng, merge đệ quy và parser query lồng nhau mới ô nhiễm; gadget đọc innerHTML kế thừa; chặn mỗi __proto__ hoặc lọc chuỗi một lần vẫn lọt; safeMerge, freeze chặn được; --disable-proto=delete không chặn constructor.prototype');
