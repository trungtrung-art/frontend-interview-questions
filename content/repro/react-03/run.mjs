// Repro react-03: component khai báo bên trong thân component cha bị mount lại mỗi khi cha render.
// Dựng một form hồ sơ có khối địa chỉ, gõ vào ô địa chỉ rồi cho cha render lại (giả lập
// trạng thái "đã lưu nháp" của autosave). So sánh bảy cách viết khối địa chỉ.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
// Không cần mạng, không phụ thuộc thời gian máy: mọi cập nhật do repro chủ động gọi trong act().
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, useState, useEffect, useMemo, useCallback, memo, Profiler, createElement: h } = React;

// Gõ vào một <input> có kiểm soát: đặt value bằng setter gốc rồi bắn sự kiện input,
// giống cách trình duyệt báo cho React khi người dùng gõ.
const valueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
function type(input, text) {
  valueSetter.call(input, text);
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
}

// Số liệu đo cho mỗi biến thể.
function newLog() {
  return {
    phases: [], // phase của <Profiler id="address"> đặt BÊN TRONG khối địa chỉ
    outerPhases: [], // phase của <Profiler id="address-ngoai"> đặt Ở CHA, bọc quanh <AddressBlock />
    mounts: 0, // effect [] của khối địa chỉ chạy bao nhiêu lần
    unmounts: 0,
    blockRenders: 0, // thân khối địa chỉ chạy bao nhiêu lần
    identities: new Set(), // các giá trị khác nhau của biến component khối địa chỉ
  };
}

function onRenderFor(log) {
  return (id, phase) => log.phases.push(phase);
}

// Thân khối địa chỉ dùng chung, để mọi biến thể chỉ khác nhau ở chỗ khai báo.
function AddressFields({ log, value, onChange, country }) {
  log.blockRenders++;
  useEffect(() => {
    log.mounts++;
    return () => {
      log.unmounts++;
    };
  }, []);
  return h(
    Profiler,
    { id: 'address', onRender: onRenderFor(log) },
    h('fieldset', null, h('legend', null, `Địa chỉ (${country})`), h('input', { id: 'street', value, onChange: (e) => onChange(e.target.value) })),
  );
}

// ---------- Bảy cách viết ----------
function makeForm(variant, log, ctrl) {
  // Khối địa chỉ khai báo ở mức module (cách sửa đúng). memo để đo được việc bỏ qua render.
  const StaticAddress = memo(function StaticAddress(props) {
    return h(AddressFields, { log, ...props });
  });
  // Khối địa chỉ ở mức module, giữ state riêng (dùng cho biến thể boc-dieu-kien).
  function StaticOwnStateAddress({ country }) {
    const [value, setValue] = useState('');
    return h(AddressFields, { log, value, onChange: setValue, country });
  }

  return function ProfileForm() {
    const [status, setStatus] = useState('chưa lưu'); // autosave: cha render lại mà không đụng tới địa chỉ
    const [country, setCountry] = useState('VN');
    const [street, setStreet] = useState(''); // dùng cho các biến thể đưa state lên cha
    ctrl.setStatus = setStatus;
    ctrl.setCountry = setCountry;

    let addressNode;

    if (variant === 'long-nhau' || variant === 'long-nhau + key') {
      // Lỗi gốc: component khai báo trong thân cha để dùng chung closure (country).
      // State địa chỉ nằm trong khối con.
      function AddressBlock() {
        const [value, setValue] = useState('');
        return h(AddressFields, { log, value, onChange: setValue, country });
      }
      log.identities.add(AddressBlock);
      const blockNode = variant === 'long-nhau + key' ? h(AddressBlock, { key: 'address' }) : h(AddressBlock);
      // Thêm một Profiler đặt sai chỗ: ở cha, bọc quanh khối. Bản thân Profiler này không bị
      // mount lại (cùng type Profiler, cùng vị trí), nên nó báo update và che mất lần mount lại.
      addressNode = h(Profiler, { id: 'address-ngoai', onRender: (id, phase) => log.outerPhases.push(phase) }, blockNode);
    } else if (variant === 'dua-state-len-cha') {
      // Bẫy: đưa state lên cha để dữ liệu không mất, nhưng component vẫn khai báo lồng.
      function AddressBlock() {
        return h(AddressFields, { log, value: street, onChange: setStreet, country });
      }
      log.identities.add(AddressBlock);
      addressNode = h(AddressBlock);
    } else if (variant === 'useMemo-boc-component') {
      // Bẫy: giữ định danh bằng useMemo([]) nhưng closure bị đóng băng ở lần render đầu.
      const AddressBlock = useMemo(
        () =>
          function AddressBlock() {
            const [value, setValue] = useState('');
            return h(AddressFields, { log, value, onChange: setValue, country });
          },
        [],
      );
      log.identities.add(AddressBlock);
      addressNode = h(AddressBlock);
    } else if (variant === 'ham-tra-jsx') {
      // Giữ closure nhưng gọi như hàm trả JSX: không có component riêng, không có hook bên trong.
      const renderAddress = () => {
        log.blockRenders++;
        return h('fieldset', null, h('legend', null, `Địa chỉ (${country})`), h('input', { id: 'street', value: street, onChange: (e) => setStreet(e.target.value) }));
      };
      log.identities.add(StaticAddress); // không có biến component nào đổi
      addressNode = h(Profiler, { id: 'address', onRender: onRenderFor(log) }, renderAddress());
    } else if (variant === 'boc-dieu-kien') {
      // Khối khai báo đúng ở mức module (định danh không đổi), key không đổi, nhưng một thẻ bọc
      // theo điều kiện nằm GIỮA Profiler ở cha và khối: cấu trúc đổi ngay dưới Profiler ở cha.
      log.identities.add(StaticOwnStateAddress);
      const blockNode = h(StaticOwnStateAddress, { key: 'address', country });
      const inner = status === 'đã lưu nháp' ? h('div', { className: 'saved' }, blockNode) : blockNode;
      addressNode = h(Profiler, { id: 'address-ngoai', onRender: (id, phase) => log.outerPhases.push(phase) }, inner);
    } else if (variant === 'tach-ra-ngoai') {
      // Cách sửa: component ở mức module, nhận dữ liệu qua props, onChange ổn định.
      const onChange = useCallback((v) => setStreet(v), []);
      log.identities.add(StaticAddress);
      addressNode = h(StaticAddress, { value: street, onChange, country });
    }

    return h('form', null, h('p', { id: 'status' }, status), addressNode);
  };
}

async function runVariant(variant) {
  const log = newLog();
  const ctrl = {};
  const Form = makeForm(variant, log, ctrl);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => root.render(h(Form)));
  const inputBefore = container.querySelector('#street');
  inputBefore.focus();
  const focusAfterFocusCall = document.activeElement === inputBefore;

  // Bước 1: gõ "12 Lê Lợi" (một lần đổi value).
  await act(async () => type(inputBefore, '12 Lê Lợi'));
  const inputAfterTyping = container.querySelector('#street');
  const afterTyping = {
    value: inputAfterTyping.value,
    sameNode: inputAfterTyping === inputBefore,
    focused: document.activeElement === inputAfterTyping,
    activeTag: document.activeElement.tagName,
  };

  // Bước 2: autosave đổi trạng thái của cha, không đụng gì tới địa chỉ.
  // Đặt lại focus vào ô hiện tại trước, để đo riêng tác động của lần render này.
  inputAfterTyping.focus();
  const blockRendersBeforeStatus = log.blockRenders;
  await act(async () => ctrl.setStatus('đã lưu nháp'));
  const inputAfterStatus = container.querySelector('#street');
  const afterStatus = {
    value: inputAfterStatus.value,
    sameNode: inputAfterStatus === inputAfterTyping,
    focused: document.activeElement === inputAfterStatus,
    activeTag: document.activeElement.tagName,
    blockRendered: log.blockRenders > blockRendersBeforeStatus,
  };

  // Bước 3: đổi quốc gia, khối địa chỉ phải hiện quốc gia mới.
  await act(async () => ctrl.setCountry('US'));
  const legend = container.querySelector('legend').textContent;

  await act(async () => root.unmount());
  container.remove();

  return {
    variant,
    focusAfterFocusCall,
    afterTyping,
    afterStatus,
    legend,
    phases: log.phases,
    outerPhases: log.outerPhases,
    mounts: log.mounts,
    unmounts: log.unmounts,
    identities: log.identities.size,
  };
}

const variants = ['long-nhau', 'long-nhau + key', 'dua-state-len-cha', 'useMemo-boc-component', 'ham-tra-jsx', 'boc-dieu-kien', 'tach-ra-ngoai'];
const results = {};
for (const v of variants) {
  const r = await runVariant(v);
  results[v] = r;
  console.log(
    `[${v}] sau khi gõ: value="${r.afterTyping.value}", cùng node: ${r.afterTyping.sameNode}, còn focus: ${r.afterTyping.focused} (activeElement: ${r.afterTyping.activeTag}); ` +
      `sau khi autosave: value="${r.afterStatus.value}", cùng node: ${r.afterStatus.sameNode}, còn focus: ${r.afterStatus.focused} (activeElement: ${r.afterStatus.activeTag}), khối render lại: ${r.afterStatus.blockRendered}; ` +
      `legend sau khi đổi quốc gia: "${r.legend}"; Profiler phase: ${r.phases.join(',')}${r.outerPhases.length ? `; Profiler đặt ở cha: ${r.outerPhases.join(',')}` : ''}; mount: ${r.mounts}, unmount: ${r.unmounts}; số định danh component: ${r.identities}`,
  );
}

const failures = [];
function expect(cond, msg) {
  if (!cond) failures.push(msg);
}
const allMount = (p) => p.length > 1 && p.every((x) => x === 'mount');
const mountThenUpdates = (p) => p[0] === 'mount' && p.length > 1 && p.slice(1).every((x) => x === 'update');

for (const v of variants) expect(results[v].focusAfterFocusCall, `${v}: focus() phải đặt được focus vào ô địa chỉ`);

// Lồng nhau, state trong khối con: gõ không làm cha render nên còn nguyên;
// autosave làm cha render thì khối bị mount lại: mất chữ, mất focus, node mới.
{
  const r = results['long-nhau'];
  expect(r.afterTyping.value === '12 Lê Lợi' && r.afterTyping.sameNode && r.afterTyping.focused, 'long-nhau: gõ xong phải còn chữ, cùng node, còn focus (cha chưa render)');
  expect(r.afterStatus.value === '', `long-nhau: autosave phải làm trắng ô địa chỉ, thấy "${r.afterStatus.value}"`);
  expect(!r.afterStatus.sameNode, 'long-nhau: autosave phải thay <input> bằng node mới');
  expect(!r.afterStatus.focused && r.afterStatus.activeTag === 'BODY', `long-nhau: autosave phải làm mất focus về BODY, thấy ${r.afterStatus.activeTag}`);
  expect(r.phases.join(",") === "mount,update,mount,mount", `long-nhau: phase phải là mount (lần đầu), update (gõ, chỉ con render), mount (autosave), mount (đổi quốc gia), thấy ${r.phases.join(',')}`);
  expect(r.mounts === 3 && r.unmounts === 3, `long-nhau: phải mount 3 lần, unmount 3 lần, thấy ${r.mounts}/${r.unmounts}`);
  expect(r.outerPhases.join(",") === "mount,update,update,update", `long-nhau: Profiler đặt ở cha bọc quanh khối phải báo mount rồi toàn update (không thấy lần mount lại), thấy ${r.outerPhases.join(',')}`);
  expect(r.identities === 3, `long-nhau: 3 lần render cha phải tạo 3 định danh component, thấy ${r.identities}`);
}
// Thêm key cố định không cứu được: type đổi thì key không có tác dụng.
{
  const r = results['long-nhau + key'];
  expect(r.afterStatus.value === '' && !r.afterStatus.sameNode && !r.afterStatus.focused, 'long-nhau + key: key cố định vẫn phải mất chữ, mất node, mất focus');
  expect(r.phases.join(",") === "mount,update,mount,mount" && r.mounts === 3, `long-nhau + key: vẫn phải mount lại mỗi lần cha render, thấy phase ${r.phases.join(',')}`);
  expect(r.outerPhases.join(",") === "mount,update,update,update", `long-nhau + key: Profiler đặt ở cha phải báo mount rồi toàn update, thấy ${r.outerPhases.join(',')}`);
}
// Đưa state lên cha: chữ còn, nhưng mỗi phím gõ làm cha render nên ô bị thay và mất focus ngay khi gõ.
{
  const r = results['dua-state-len-cha'];
  expect(r.afterTyping.value === '12 Lê Lợi', `dua-state-len-cha: chữ phải còn, thấy "${r.afterTyping.value}"`);
  expect(!r.afterTyping.sameNode && !r.afterTyping.focused && r.afterTyping.activeTag === 'BODY', 'dua-state-len-cha: ngay khi gõ, <input> phải bị thay và mất focus về BODY');
  expect(r.afterStatus.value === '12 Lê Lợi' && !r.afterStatus.focused, 'dua-state-len-cha: sau autosave chữ còn nhưng vẫn mất focus');
  expect(allMount(r.phases) && r.mounts === 4, `dua-state-len-cha: phải mount lại mỗi lần cha render (4 lần), thấy ${r.mounts}, phase ${r.phases.join(',')}`);
}
// useMemo([]) giữ định danh: chữ và focus còn, nhưng closure đóng băng nên quốc gia vẫn là VN.
{
  const r = results['useMemo-boc-component'];
  expect(r.afterStatus.value === '12 Lê Lợi' && r.afterStatus.sameNode && r.afterStatus.focused, 'useMemo-boc-component: autosave không được làm mất chữ hay focus');
  expect(r.identities === 1 && r.mounts === 1, `useMemo-boc-component: phải giữ 1 định danh và mount 1 lần, thấy ${r.identities}/${r.mounts}`);
  expect(r.legend === 'Địa chỉ (VN)', `useMemo-boc-component: closure cũ phải vẫn hiện VN sau khi đổi sang US, thấy "${r.legend}"`);
}
// Hàm trả JSX: không mount lại, nhưng không có ranh giới component nên chạy lại theo mọi lần cha render.
{
  const r = results['ham-tra-jsx'];
  expect(r.afterTyping.sameNode && r.afterTyping.focused && r.afterStatus.sameNode && r.afterStatus.focused, 'ham-tra-jsx: phải giữ node và focus');
  expect(r.afterStatus.value === '12 Lê Lợi' && r.legend === 'Địa chỉ (US)', 'ham-tra-jsx: phải giữ chữ và hiện quốc gia mới');
  expect(mountThenUpdates(r.phases), `ham-tra-jsx: phase phải là mount rồi update, thấy ${r.phases.join(',')}`);
  expect(r.afterStatus.blockRendered, 'ham-tra-jsx: autosave phải chạy lại hàm render địa chỉ (không bỏ qua được)');
}
// Thẻ bọc theo điều kiện nằm dưới Profiler ở cha: Profiler ở cha vẫn báo update, key và định danh
// không đổi, nhưng khối vẫn bị mount lại khi thẻ bọc xuất hiện.
{
  const r = results['boc-dieu-kien'];
  expect(r.identities === 1, `boc-dieu-kien: định danh component phải không đổi (1), thấy ${r.identities}`);
  expect(r.outerPhases.join(",") === "mount,update,update,update", `boc-dieu-kien: Profiler ở cha phải báo mount rồi toàn update, thấy ${r.outerPhases.join(',')}`);
  expect(r.phases.join(",") === "mount,update,mount,update", `boc-dieu-kien: Profiler trong khối phải báo mount, update (gõ), mount (thẻ bọc xuất hiện), update (đổi quốc gia), thấy ${r.phases.join(',')}`);
  expect(r.afterStatus.value === '' && !r.afterStatus.sameNode && !r.afterStatus.focused, 'boc-dieu-kien: khi thẻ bọc xuất hiện phải mất chữ, mất node, mất focus');
  expect(r.mounts === 2 && r.unmounts === 2, `boc-dieu-kien: phải mount 2 lần, thấy ${r.mounts}/${r.unmounts}`);
}
// Tách ra ngoài + props + memo: không mount lại, autosave không làm khối render lại.
{
  const r = results['tach-ra-ngoai'];
  expect(r.afterTyping.sameNode && r.afterTyping.focused && r.afterStatus.sameNode && r.afterStatus.focused, 'tach-ra-ngoai: phải giữ node và focus');
  expect(r.afterStatus.value === '12 Lê Lợi' && r.legend === 'Địa chỉ (US)', 'tach-ra-ngoai: phải giữ chữ và hiện quốc gia mới');
  expect(mountThenUpdates(r.phases) && r.mounts === 1 && r.unmounts === 1, `tach-ra-ngoai: phải mount 1 lần, phase mount rồi update, thấy ${r.mounts}, ${r.phases.join(',')}`);
  expect(!r.afterStatus.blockRendered, 'tach-ra-ngoai: memo phải bỏ qua render khối địa chỉ khi chỉ trạng thái autosave đổi');
}

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-03 đạt kỳ vọng: component khai báo lồng bị mount lại mỗi lần cha render (key không cứu được, Profiler đặt ở cha không thấy được); thẻ bọc theo điều kiện dưới Profiler ở cha cũng làm mount lại dù định danh không đổi; đưa state lên cha giữ chữ nhưng vẫn mất focus; useMemo giữ định danh nhưng đóng băng closure; hàm trả JSX và tách ra ngoài đều giữ state, chỉ tách ra ngoài + memo bỏ qua được render',
);
