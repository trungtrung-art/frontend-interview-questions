// Repro js-05: method truyền vào addEventListener mất this; so arrow field, bind,
// method trên prototype với handleEvent, và một listener ủy quyền ở cấp lưới.
// Chạy: cd content/repro/js-05 && node run.mjs  (thoát 0 nếu đúng kỳ vọng, 1 nếu sai)
import v8 from 'node:v8';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc');

const loi = [];
const kiem = (dk, lyDo) => {
  if (!dk) loi.push(lyDo);
};

// ---------- A. this do cách gọi quyết định ----------
console.log('--- A. this của method truyền làm listener ---');
{
  const target = new EventTarget();
  let thisNhanDuoc;
  class Cell {
    value = 42;
    onClick() {
      thisNhanDuoc = this;
      return this;
    }
  }
  const cell = new Cell();
  target.addEventListener('ping', cell.onClick); // truyền thẳng method
  target.dispatchEvent(new Event('ping'));
  const laTarget = thisNhanDuoc === target;
  console.log(`[A1] addEventListener('ping', cell.onClick): this là EventTarget = ${laTarget}, là instance = ${thisNhanDuoc === cell}`);
  kiem(laTarget, 'A1: method truyền thẳng làm listener phải nhận this là EventTarget (currentTarget), không phải instance');

  const tach = cell.onClick;
  const thisKhiGoiTrong = tach();
  console.log(`[A2] gọi method đã tách khỏi object: this = ${thisKhiGoiTrong}`);
  kiem(thisKhiGoiTrong === undefined, 'A2: method tách rời trong class (strict mode) phải có this là undefined');
}

// ---------- B. Mỗi instance một hàm hay dùng chung một bản ----------
console.log('--- B. Hàm riêng mỗi instance hay một bản trên prototype ---');
class ProtoCell {
  constructor(r, c) {
    this.r = r;
    this.c = c;
  }
  handleEvent() {
    return this.r;
  }
}
class ArrowCell {
  handle = () => this.r;
  constructor(r, c) {
    this.r = r;
    this.c = c;
  }
}
class BindCell {
  constructor(r, c) {
    this.r = r;
    this.c = c;
    this.handle = this.handle.bind(this);
  }
  handle() {
    return this.r;
  }
}
{
  const p1 = new ProtoCell(0, 0), p2 = new ProtoCell(0, 1);
  const a1 = new ArrowCell(0, 0), a2 = new ArrowCell(0, 1);
  const b1 = new BindCell(0, 0), b2 = new BindCell(0, 1);
  const protoChung = p1.handleEvent === p2.handleEvent && !Object.hasOwn(p1, 'handleEvent');
  const arrowRieng = a1.handle !== a2.handle && Object.hasOwn(a1, 'handle') && !('handle' in ArrowCell.prototype);
  const bindRieng = b1.handle !== b2.handle && Object.hasOwn(b1, 'handle');
  console.log(`[B1] prototype: hai instance dùng chung một hàm = ${protoChung}`);
  console.log(`[B1] arrow field: mỗi instance một hàm riêng, nằm trên instance, không có trên prototype = ${arrowRieng}`);
  console.log(`[B1] bind trong constructor: mỗi instance một hàm riêng = ${bindRieng}`);
  kiem(protoChung, 'B1: method trên prototype phải dùng chung một hàm');
  kiem(arrowRieng, 'B1: arrow field phải là hàm riêng trên từng instance');
  kiem(bindRieng, 'B1: bind trong constructor phải tạo hàm riêng cho từng instance');
}

function doBoNho(Ctor, n) {
  gc();
  gc();
  const truoc = process.memoryUsage().heapUsed;
  const arr = new Array(n);
  for (let i = 0; i < n; i++) arr[i] = new Ctor(i, i % 50);
  gc();
  gc();
  const sau = process.memoryUsage().heapUsed;
  // giữ arr sống tới sau khi đo
  if (arr.length !== n) throw new Error('không xảy ra');
  return (sau - truoc) / n;
}
{
  const N = 50_000;
  // chạy nháp một lần cho ổn định hidden class
  doBoNho(ProtoCell, 1000);
  doBoNho(ArrowCell, 1000);
  doBoNho(BindCell, 1000);
  const proto = doBoNho(ProtoCell, N);
  const arrow = doBoNho(ArrowCell, N);
  const bind = doBoNho(BindCell, N);
  console.log(`[B2] heap tăng thêm trên mỗi instance (N = ${N}): prototype ≈ ${proto.toFixed(0)} byte, arrow field ≈ ${arrow.toFixed(0)} byte, bind ≈ ${bind.toFixed(0)} byte`);
  // biên rộng: chỉ đòi mỗi hàm riêng tốn thêm ít nhất 16 byte mỗi instance
  kiem(arrow > proto + 16, `B2: arrow field phải tốn nhiều hơn prototype rõ rệt (${arrow.toFixed(0)} so với ${proto.toFixed(0)})`);
  kiem(bind > proto + 16, `B2: bind phải tốn nhiều hơn prototype rõ rệt (${bind.toFixed(0)} so với ${proto.toFixed(0)})`);
}

// ---------- C. Kế thừa và test ----------
console.log('--- C. Arrow field với lớp con và spy trên prototype ---');
{
  class Base {
    onClick = () => 'base';
  }
  class SubGoiSuper extends Base {
    onClick = () => 'sub+' + super.onClick();
  }
  let loiSuper = null;
  try {
    new SubGoiSuper().onClick();
  } catch (e) {
    loiSuper = e;
  }
  console.log(`[C1] lớp con gọi super.onClick() khi lớp cha dùng arrow field: ${loiSuper ? loiSuper.constructor.name + ': ' + loiSuper.message : 'không lỗi'}`);
  kiem(loiSuper instanceof TypeError, 'C1: super.onClick phải không tồn tại (TypeError) vì arrow field không nằm trên prototype');

  class SubMethod extends Base {
    onClick() {
      return 'sub';
    }
  }
  const kq = new SubMethod().onClick();
  console.log(`[C2] lớp con override bằng method thường, gọi instance.onClick() ra: "${kq}"`);
  kiem(kq === 'base', 'C2: field của lớp cha trên instance phải che method của lớp con trên prototype');

  // spy kiểu vi.spyOn(Class.prototype, 'method'): thay hàm trên prototype
  const daySpy = (obj, ten) => {
    const goc = obj[ten];
    const spy = { soLan: 0 };
    obj[ten] = function (...args) {
      spy.soLan++;
      return goc.apply(this, args);
    };
    spy.khoiPhuc = () => {
      obj[ten] = goc;
    };
    return spy;
  };
  class ProtoBtn {
    click() {
      return 1;
    }
  }
  class ArrowBtn {
    click = () => 1;
  }
  const s1 = daySpy(ProtoBtn.prototype, 'click');
  const pb = new ProtoBtn();
  pb.click();
  s1.khoiPhuc();
  const coTrenProto = 'click' in ArrowBtn.prototype;
  let s2 = { soLan: 0 };
  if (coTrenProto) s2 = daySpy(ArrowBtn.prototype, 'click');
  const ab = new ArrowBtn();
  ab.click();
  console.log(`[C3] spy trên prototype: method thường bắt được ${s1.soLan} lần gọi; arrow field có trên prototype = ${coTrenProto}, spy bắt được ${s2.soLan} lần`);
  kiem(s1.soLan === 1, 'C3: spy trên prototype phải bắt được lời gọi method thường');
  kiem(!coTrenProto && s2.soLan === 0, 'C3: arrow field không có trên prototype nên spy trên prototype không bắt được');
}

// ---------- D. Gỡ listener cần đúng tham chiếu ----------
console.log('--- D. removeEventListener ---');
{
  const target = new EventTarget();
  class C {
    n = 0;
    onPing() {
      this.n++;
    }
  }
  const c = new C();
  target.addEventListener('ping', c.onPing.bind(c));
  target.removeEventListener('ping', c.onPing.bind(c)); // bind mới: tham chiếu khác
  target.dispatchEvent(new Event('ping'));
  console.log(`[D1] gỡ bằng một lần bind mới: listener vẫn chạy, n = ${c.n}`);
  kiem(c.n === 1, 'D1: bind lần hai tạo hàm khác nên không gỡ được listener cũ');

  const c2 = new C();
  const giu = c2.onPing.bind(c2);
  target.addEventListener('ping', giu);
  target.removeEventListener('ping', giu);
  target.dispatchEvent(new Event('ping'));
  console.log(`[D2] gỡ bằng đúng tham chiếu đã giữ: n = ${c2.n}`);
  kiem(c2.n === 0, 'D2: gỡ bằng đúng tham chiếu phải gỡ được listener');

  const ctrl = new AbortController();
  const c3 = new C();
  target.addEventListener('ping', (e) => c3.onPing(e), { signal: ctrl.signal });
  ctrl.abort();
  target.dispatchEvent(new Event('ping'));
  console.log(`[D3] gỡ bằng AbortSignal, không cần giữ tham chiếu hàm: n = ${c3.n}`);
  kiem(c3.n === 0, 'D3: abort() phải gỡ listener đăng ký với signal');
}

// ---------- E. handleEvent: object làm listener ----------
console.log('--- E. handleEvent ---');
{
  const target = new EventTarget();
  const a = new ProtoCell(7, 1);
  const b = new ProtoCell(9, 2);
  let thisDung = null;
  const goc = ProtoCell.prototype.handleEvent;
  ProtoCell.prototype.handleEvent = function (e) {
    thisDung = this;
    return goc.call(this, e);
  };
  target.addEventListener('ping', a);
  target.dispatchEvent(new Event('ping'));
  ProtoCell.prototype.handleEvent = goc;
  target.removeEventListener('ping', a);
  console.log(`[E1] truyền instance làm listener: this trong handleEvent là instance = ${thisDung === a}, hai instance dùng chung handleEvent = ${a.handleEvent === b.handleEvent}`);
  kiem(thisDung === a, 'E1: this trong handleEvent phải là object đã đăng ký');
}

// ---------- F. Ủy quyền ở cấp lưới ----------
console.log('--- F. Một listener ủy quyền ở cấp lưới ---');
{
  const dom = new JSDOM('<!doctype html><div id="grid"></div>');
  const { document } = dom.window;
  const grid = document.getElementById('grid');
  const ROWS = 100, COLS = 50;
  const theoO = new WeakMap();
  class GridCell {
    constructor(el, r, c) {
      this.el = el;
      this.r = r;
      this.c = c;
      this.clicks = 0;
    }
    onClick() {
      this.clicks++;
    }
  }
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const td = document.createElement('div');
      td.dataset.cell = `${r}:${c}`;
      const span = document.createElement('span'); // con bên trong ô
      span.textContent = `${r},${c}`;
      td.append(span);
      grid.append(td);
      theoO.set(td, new GridCell(td, r, c));
    }
  }
  let soLanGoi = 0;
  let thisLaGrid = false;
  grid.addEventListener('click', function (e) {
    soLanGoi++;
    thisLaGrid = this === grid && e.currentTarget === grid;
    const o = e.target.closest('[data-cell]');
    if (!o || !grid.contains(o)) return;
    theoO.get(o)?.onClick();
  });
  const span = grid.querySelector('[data-cell="42:7"] span');
  span.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  const inst = theoO.get(grid.querySelector('[data-cell="42:7"]'));
  console.log(`[F1] ${ROWS * COLS} ô, 1 listener ở lưới; bấm vào span bên trong ô 42:7: target là SPAN = ${span.tagName === 'SPAN'}, this là lưới = ${thisLaGrid}, instance 42:7 nhận ${inst.clicks} click`);
  kiem(soLanGoi === 1 && inst.clicks === 1, 'F1: listener ở lưới phải tìm đúng instance từ event.target bằng closest');
  kiem(thisLaGrid, 'F1: this trong listener ủy quyền phải là phần tử gắn listener (currentTarget)');

  grid.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  console.log(`[F2] bấm vào khoảng trống của lưới (target là lưới): bỏ qua an toàn, tổng click ô 42:7 vẫn = ${inst.clicks}`);
  kiem(inst.clicks === 1, 'F2: click không trúng ô nào phải bị bỏ qua');
}

// ---------- G. Ủy quyền khi có shadow DOM ----------
console.log('--- G. Ủy quyền khi có shadow DOM ---');
{
  const dom = new JSDOM('<!doctype html><body></body>');
  const { document, MouseEvent, Event: DomEvent } = dom.window;
  const timO = (path) => path.find((n) => n.nodeType === 1 && n.hasAttribute('data-cell')) ?? null;

  // G1: lưới nằm trong shadow root (open) của một host, listener ủy quyền đặt ở document
  const host = document.createElement('div');
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  const grid = document.createElement('div');
  root.append(grid);
  const o = document.createElement('div');
  o.setAttribute('data-cell', '3:4');
  const span = document.createElement('span');
  o.append(span);
  grid.append(o);
  let g1 = null;
  document.addEventListener('click', (e) => {
    g1 = {
      targetLaHost: e.target === host,
      closest: e.target.closest('[data-cell]'),
      quaPath: timO(e.composedPath()),
    };
  });
  span.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
  console.log(`[G1] lưới trong shadow root open, listener ở document: target là host = ${g1?.targetLaHost}, target.closest('[data-cell]') = ${g1?.closest}, tìm qua composedPath() ra ô ${g1?.quaPath?.getAttribute('data-cell')}`);
  kiem(g1?.targetLaHost === true, 'G1: ra khỏi shadow root, event.target phải bị retarget về host');
  kiem(g1?.closest === null, 'G1: closest() từ host không đi xuyên vào shadow root nên phải ra null');
  kiem(g1?.quaPath === o, 'G1: composedPath() phải chứa ô bên trong shadow root (mode open)');

  // G2: cùng cấu trúc nhưng shadow root closed
  const host2 = document.createElement('div');
  document.body.append(host2);
  const root2 = host2.attachShadow({ mode: 'closed' });
  const o2 = document.createElement('div');
  o2.setAttribute('data-cell', '5:6');
  root2.append(o2);
  let g2 = undefined;
  document.addEventListener('click', (e) => {
    if (e.target === host2) g2 = timO(e.composedPath());
  });
  o2.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
  console.log(`[G2] shadow root closed: composedPath() thấy ô bên trong = ${g2 != null}`);
  kiem(g2 === null, 'G2: với shadow root closed, composedPath() nhìn từ ngoài không được chứa node bên trong');

  // G3: sự kiện tự phát không có composed: true thì không ra khỏi shadow root
  let g3KhongComposed = 0, g3Composed = 0;
  document.addEventListener('cell-select', (e) => {
    if (e.composed) g3Composed++;
    else g3KhongComposed++;
  });
  span.dispatchEvent(new DomEvent('cell-select', { bubbles: true }));
  span.dispatchEvent(new DomEvent('cell-select', { bubbles: true, composed: true }));
  console.log(`[G3] sự kiện tự phát bubbles: true nhưng thiếu composed: document nhận ${g3KhongComposed} lần; có composed: true: nhận ${g3Composed} lần`);
  kiem(g3KhongComposed === 0 && g3Composed === 1, 'G3: chỉ sự kiện composed mới ra khỏi shadow root');
}

// ---------- H. Con gọi stopPropagation(): nghe ở pha capture trên lưới ----------
console.log('--- H. Con gọi stopPropagation() ---');
{
  const dom = new JSDOM('<!doctype html><body><div id="grid"></div></body>');
  const { document, MouseEvent } = dom.window;
  const grid = document.getElementById('grid');
  const o = document.createElement('div');
  o.setAttribute('data-cell', '1:1');
  const tip = document.createElement('span'); // phần tử của "thư viện tooltip"
  o.append(tip);
  grid.append(o);
  const thuTu = [];
  // thư viện bên thứ ba: chặn nổi bọt và gọi preventDefault ở handler của nó
  tip.addEventListener('click', (e) => {
    thuTu.push('con');
    e.stopPropagation();
    e.preventDefault();
  });
  let noiBot = 0;
  grid.addEventListener('click', () => {
    noiBot++;
    thuTu.push('lưới-nổi-bọt');
  });
  let capture = 0;
  let defaultPreventedLucCapture = null;
  grid.addEventListener(
    'click',
    (e) => {
      capture++;
      thuTu.push('lưới-capture');
      defaultPreventedLucCapture = e.defaultPrevented;
    },
    { capture: true },
  );
  const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
  tip.dispatchEvent(ev);
  console.log(`[H1] con gọi stopPropagation(): listener nổi bọt ở lưới nhận ${noiBot} lần; listener capture: true ở lưới nhận ${capture} lần`);
  kiem(noiBot === 0 && capture === 1, 'H1: stopPropagation ở con phải chặn listener nổi bọt của lưới nhưng không chặn listener capture');
  console.log(`[H2] thứ tự chạy: ${thuTu.join(' → ')}; lúc listener capture chạy, defaultPrevented = ${defaultPreventedLucCapture}, sau khi xong = ${ev.defaultPrevented}`);
  kiem(thuTu.join(',') === 'lưới-capture,con', 'H2: listener capture ở lưới phải chạy trước handler của con');
  kiem(defaultPreventedLucCapture === false && ev.defaultPrevented === true, 'H2: listener capture chạy trước nên chưa thấy preventDefault() của con');
}

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log('✓ Repro js-05 đạt kỳ vọng: this của listener do cách gọi quyết định; arrow field và bind tạo một hàm cho mỗi instance còn method trên prototype dùng chung một bản; arrow field không gọi được qua super, che method của lớp con và không bị spy trên prototype bắt; gỡ listener cần đúng tham chiếu hoặc AbortSignal; một listener ủy quyền tìm đúng instance qua closest; khi lưới nằm trong shadow root, target bị retarget về host và phải tìm ô qua composedPath()');
