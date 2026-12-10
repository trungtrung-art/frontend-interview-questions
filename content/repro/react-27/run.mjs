// Repro react-27: quản lý focus của modal tự làm trong React.
// Render component thật bằng React 19 trên DOM của jsdom (bọc StrictMode, dùng act). Ba phần:
//   1. naive  : {open && <DivModal/>}, chỉ focus nút đầu khi mở. Đóng xong focus rơi về <body>.
//   2. fixed  : hook useModalFocus lưu phần tử đang focus khi mở, bẫy Tab và Shift+Tab, Esc để đóng,
//               cleanup trả focus về nút đã mở. Kiểm cả khi nút mở đã bị gỡ khỏi DOM.
//   3. thu-tu : khi component bị gỡ, cleanup của useLayoutEffect chạy lúc node còn trong DOM,
//               cleanup của useEffect chạy khi node đã rời DOM (lý do close() của <dialog> phải
//               gọi trong cleanup của useLayoutEffect, xem index.html và do-tu-dong.mjs).
// jsdom không có HTMLDialogElement.showModal() và không có thuộc tính inert, cũng không tự di chuyển
// focus khi nhấn Tab; phần đó kiểm bằng trình duyệt thật trong do-tu-dong.mjs.
// Tự kiểm tra: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1. Không cần mạng, tất định.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, StrictMode, useState, useRef, useEffect, useLayoutEffect, createElement: h } = React;

const loi = [];
const kiem = (dieuKien, moTa) => {
  console.log(`${dieuKien ? '✓' : '✗'} ${moTa}`);
  if (!dieuKien) loi.push(moTa);
};
const ten = (el) => (el ? (el.id ? '#' + el.id : el.tagName) : 'null');
const focusHienTai = () => ten(document.activeElement);

function mount(element) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  act(() => root.render(h(StrictMode, null, element)));
  return { container, root };
}
function bam(id) {
  const el = document.getElementById(id);
  el.focus();
  act(() => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
}
function nhanPhim(key, shiftKey = false) {
  const ev = new window.KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
  act(() => document.activeElement.dispatchEvent(ev));
  return ev.defaultPrevented;
}

// ---------- 1. naive ----------
function DivModalNaive({ onClose }) {
  const okRef = useRef(null);
  useEffect(() => {
    okRef.current.focus();
  }, []);
  return h(
    'div',
    { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'n-title' },
    h('h2', { id: 'n-title' }, 'Modal div'),
    h('button', { id: 'n-ok', ref: okRef }, 'Đồng ý'),
    h('button', { id: 'n-dong', onClick: onClose }, 'Đóng'),
  );
}
function AppNaive() {
  const [open, setOpen] = useState(false);
  return h(
    'div',
    null,
    h('button', { id: 'n-mo', onClick: () => setOpen(true) }, 'Mở'),
    open && h(DivModalNaive, { onClose: () => setOpen(false) }),
  );
}

{
  const { container, root } = mount(h(AppNaive));
  bam('n-mo');
  kiem(focusHienTai() === '#n-ok', `[naive] mở modal, focus vào #n-ok (thấy ${focusHienTai()})`);
  bam('n-dong');
  kiem(focusHienTai() === 'BODY', `[naive] đóng modal, focus rơi về BODY thay vì nút mở #n-mo (thấy ${focusHienTai()})`);
  act(() => root.unmount());
  container.remove();
}

// ---------- 2. fixed ----------
const TABBABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function useModalFocus(dialogRef, onClose) {
  useEffect(() => {
    const opener = document.activeElement; // phần tử đã mở modal
    const dialog = dialogRef.current;
    dialog.querySelector(TABBABLE)?.focus();
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = [...dialog.querySelectorAll(TABBABLE)];
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    dialog.addEventListener('keydown', onKeyDown);
    return () => {
      dialog.removeEventListener('keydown', onKeyDown);
      // Nút mở có thể đã bị gỡ (ví dụ dòng chứa nó bị xóa): khi đó đưa focus về chỗ dự phòng.
      if (opener && opener.isConnected) opener.focus();
      else document.getElementById('f-du-phong')?.focus();
    };
  }, [dialogRef, onClose]);
}
function DivModalFixed({ onClose }) {
  const ref = useRef(null);
  useModalFocus(ref, onClose);
  return h(
    'div',
    { ref, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'f-title' },
    h('h2', { id: 'f-title' }, 'Modal div có quản lý focus'),
    h('button', { id: 'f-ok' }, 'Đồng ý'),
    h('input', { id: 'f-ten', 'aria-label': 'Tên' }),
    h('button', { id: 'f-dong', onClick: onClose }, 'Đóng'),
  );
}
function AppFixed() {
  const [open, setOpen] = useState(false);
  const [coNutMo, setCoNutMo] = useState(true);
  const close = React.useCallback(() => setOpen(false), []);
  return h(
    'div',
    null,
    h('h1', { id: 'f-du-phong', tabIndex: -1 }, 'Danh sách'),
    coNutMo && h('button', { id: 'f-mo', onClick: () => setOpen(true) }, 'Mở'),
    open && h(DivModalFixed, { onClose: close }),
    h('button', { id: 'f-go-nut-mo', onClick: () => setCoNutMo(false) }, 'Gỡ nút mở'),
  );
}

{
  const { container, root } = mount(h(AppFixed));
  bam('f-mo');
  kiem(focusHienTai() === '#f-ok', `[fixed] mở modal (StrictMode), focus vào #f-ok (thấy ${focusHienTai()})`);
  document.getElementById('f-dong').focus();
  const chanTab = nhanPhim('Tab');
  kiem(chanTab && focusHienTai() === '#f-ok', `[fixed] Tab ở phần tử cuối quay về #f-ok, preventDefault = ${chanTab} (thấy ${focusHienTai()})`);
  const chanShift = nhanPhim('Tab', true);
  kiem(chanShift && focusHienTai() === '#f-dong', `[fixed] Shift+Tab ở phần tử đầu sang #f-dong (thấy ${focusHienTai()})`);
  document.getElementById('f-ok').focus();
  const giuaChung = nhanPhim('Tab');
  kiem(!giuaChung, '[fixed] Tab ở giữa không bị chặn, để trình duyệt tự đi tiếp');
  kiem(focusHienTai() === '#f-ok', `[jsdom] Tab không bị chặn nhưng jsdom không tự di chuyển focus, vẫn ở #f-ok (thấy ${focusHienTai()}), nên phải kiểm Tab trên trình duyệt thật`);
  bam('f-dong');
  kiem(focusHienTai() === '#f-mo', `[fixed] đóng bằng nút, focus trả về #f-mo (thấy ${focusHienTai()})`);
  bam('f-mo');
  nhanPhim('Escape');
  const conModal = !!document.getElementById('f-ok');
  kiem(!conModal && focusHienTai() === '#f-mo', `[fixed] Esc đóng modal và trả focus về #f-mo (thấy ${focusHienTai()})`);
  // Nút mở bị gỡ khi modal đang mở
  bam('f-mo');
  act(() => document.getElementById('f-go-nut-mo').dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
  document.getElementById('f-ok').focus();
  nhanPhim('Escape');
  kiem(focusHienTai() === '#f-du-phong', `[fixed] nút mở đã bị gỡ, focus về chỗ dự phòng #f-du-phong thay vì BODY (thấy ${focusHienTai()})`);
  act(() => root.unmount());
  container.remove();
}

// ---------- 3. thứ tự cleanup khi gỡ component ----------
{
  const ghi = [];
  function Hop() {
    const ref = useRef(null);
    useLayoutEffect(() => {
      const node = ref.current;
      return () => ghi.push(`layout:${node.isConnected}`);
    }, []);
    useEffect(() => {
      const node = ref.current;
      return () => ghi.push(`effect:${node.isConnected}`);
    }, []);
    return h('section', { ref, id: 'hop' }, 'hộp');
  }
  function App({ hien }) {
    return h('div', null, hien && h(Hop));
  }
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container); // không bọc StrictMode để chỉ ghi lần gỡ thật
  act(() => root.render(h(App, { hien: true })));
  act(() => root.render(h(App, { hien: false })));
  console.log(`  [thu-tu] ${ghi.join(', ')}`);
  kiem(ghi.includes('layout:true'), '[thu-tu] cleanup của useLayoutEffect chạy khi node còn trong DOM');
  kiem(ghi.includes('effect:false'), '[thu-tu] cleanup của useEffect chạy khi node đã rời DOM');
  act(() => root.unmount());
}

// closedby: React không có tên prop riêng cho thuộc tính này, nên viết chữ thường để nó đi thẳng xuống DOM.
{
  const { renderToStaticMarkup } = await import('react-dom/server');
  const canhBao = [];
  const goc = console.error;
  console.error = (...a) => canhBao.push(a.join(' '));
  const thuong = renderToStaticMarkup(h('dialog', { closedby: 'any' }));
  const canhBaoThuong = canhBao.length;
  const hoaChuB = renderToStaticMarkup(h('dialog', { closedBy: 'any' }));
  console.error = goc;
  kiem(thuong === '<dialog closedby="any"></dialog>' && canhBaoThuong === 0, `[closedby] closedby="any" chữ thường ra đúng thuộc tính (thấy ${thuong})`);
  kiem(canhBao.some((c) => c.includes('does not recognize') && c.includes('closedBy')), `[closedby] viết closedBy thì React cảnh báo không nhận ra prop (ra ${hoaChuB})`);
}

if (loi.length) {
  console.log(`✗ Repro react-27 không đạt: ${loi.length} kiểm tra sai`);
  process.exit(1);
}
console.log('✓ Repro react-27 đạt kỳ vọng: modal div chỉ focus nút đầu thì đóng xong focus rơi về BODY; hook lưu nút mở, bẫy Tab, Esc và trả focus (kể cả khi nút mở đã bị gỡ) thì đúng; cleanup của useLayoutEffect chạy trước khi node rời DOM, của useEffect chạy sau');
