// Repro js-20: bọc lỗi qua nhiều tầng, lỗi gộp từ nhiều promise, và tuần tự hóa lỗi để gửi lên server giám sát.
// Không cần mạng: "server" giám sát được mô phỏng bằng JSON.parse của đúng chuỗi mà client gửi đi.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in "✗ ..." và thoát 1.
import { inspect } from 'node:util';

const loi = [];
const kiem = (dieuKien, moTa) => {
  if (!dieuKien) loi.push(moTa);
};
const in_ = (nhan, noiDung) => console.log(`[${nhan}] ${noiDung}`);

// Server giám sát chỉ thấy đúng chuỗi JSON nhận được.
const serverNhan = (chuoi) => JSON.parse(chuoi);

// ---------- các tầng của ứng dụng ----------
class HttpError extends Error {
  constructor(message, options, status) {
    super(message, options);
    this.name = 'HttpError';
    this.status = status;
  }
}

// Tầng gọi API: fetch không reject khi server trả 5xx, nên tầng này tự ném HttpError.
async function goiApi(url) {
  await null;
  throw new HttpError(`HTTP 503 ở ${url}`, undefined, 503);
}

// Tầng service, cách cũ: bắt rồi ném lỗi mới, không giữ lỗi gốc.
async function layDonHangCu(id) {
  try {
    return await goiApi(`/api/orders/${id}`);
  } catch {
    throw new Error('Không tải được đơn hàng');
  }
}

// Tầng service, cách sửa: bọc lỗi bằng cause.
async function layDonHangMoi(id) {
  try {
    return await goiApi(`/api/orders/${id}`);
  } catch (err) {
    throw new Error('Không tải được đơn hàng', { cause: err });
  }
}

// Bộ tuần tự hóa tường minh: name, message, stack, cause (đệ quy), errors của AggregateError,
// thuộc tính riêng enumerable (ví dụ status), có giới hạn độ sâu và chống vòng lặp.
function serializeError(value, doSau = 0, daThay = new WeakSet()) {
  if (value === null || typeof value !== 'object') return value;
  if (daThay.has(value)) return '[Vòng lặp]';
  if (doSau > 5) return '[Quá sâu]';
  daThay.add(value);
  if (!(value instanceof Error)) {
    const out = {};
    for (const k of Object.keys(value)) out[k] = serializeError(value[k], doSau + 1, daThay);
    daThay.delete(value);
    return out;
  }
  const out = { name: value.name, message: value.message, stack: value.stack };
  for (const k of Object.keys(value)) {
    if (k !== 'cause' && k !== 'errors') out[k] = serializeError(value[k], doSau + 1, daThay);
  }
  if ('cause' in value) out.cause = serializeError(value.cause, doSau + 1, daThay);
  if (Array.isArray(value.errors)) out.errors = value.errors.map((e) => serializeError(e, doSau + 1, daThay));
  daThay.delete(value); // chỉ chặn vòng lặp trên đường đang đi, không chặn cùng một lỗi xuất hiện ở hai nhánh
  return out;
}

// ---------- 1. JSON.stringify một Error cho ra {} ----------
{
  const err = new TypeError('Failed to fetch');
  const chuoi = JSON.stringify({ error: err });
  const moTa = ['message', 'stack'].map(
    (k) => `${k}: own=${Object.hasOwn(err, k)}, enumerable=${Object.prototype.propertyIsEnumerable.call(err, k)}`,
  );
  const coCause = new Error('x', { cause: err });
  const causeEnum = Object.prototype.propertyIsEnumerable.call(coCause, 'cause');
  in_('JSON.stringify', `${chuoi}; spread {...err} có ${Object.keys({ ...err }).length} khóa; ${moTa.join('; ')}; cause enumerable=${causeEnum}; name là của riêng: ${Object.hasOwn(err, 'name')}`);
  kiem(chuoi === '{"error":{}}', `JSON.stringify({error: err}) phải là {"error":{}}, nhận ${chuoi}`);
  kiem(Object.keys({ ...err }).length === 0, 'spread một Error phải ra object rỗng');
  kiem(Object.hasOwn(err, 'message') && !Object.prototype.propertyIsEnumerable.call(err, 'message'), 'message phải là thuộc tính riêng không enumerable');
  kiem(Object.hasOwn(err, 'stack') && !Object.prototype.propertyIsEnumerable.call(err, 'stack'), 'stack (V8) phải là thuộc tính riêng không enumerable');
  kiem(Object.hasOwn(coCause, 'cause') && !causeEnum, 'cause phải là thuộc tính riêng không enumerable');
  kiem(!Object.hasOwn(err, 'name'), 'name của TypeError phải nằm ở prototype, không phải thuộc tính riêng');
}

// ---------- 2. Bọc lỗi không có cause làm mất stack gốc ----------
let loiMoi;
{
  let loiCu;
  try {
    await layDonHangCu(42);
  } catch (e) {
    loiCu = e;
  }
  try {
    await layDonHangMoi(42);
  } catch (e) {
    loiMoi = e;
  }
  const cuCoGoiApi = loiCu.stack.includes('goiApi');
  const cuCoService = loiCu.stack.includes('layDonHangCu');
  in_('bọc không cause', `message: "${loiCu.message}"; stack có khung layDonHangCu: ${cuCoService}; có khung goiApi: ${cuCoGoiApi}; cause: ${loiCu.cause}`);
  kiem(cuCoService && !cuCoGoiApi, 'lỗi bọc không cause phải chỉ có khung service, không có khung goiApi');
  kiem(loiCu.cause === undefined, 'lỗi bọc không cause phải không có cause');

  const goc = loiMoi.cause;
  const gocCoGoiApi = goc?.stack?.includes('goiApi');
  in_('bọc có cause', `cause là HttpError: ${goc instanceof HttpError}; cause.status: ${goc?.status}; cause.stack có khung goiApi: ${gocCoGoiApi}`);
  kiem(goc instanceof HttpError && goc.status === 503, 'cause phải là đúng HttpError gốc, status 503');
  kiem(gocCoGoiApi, 'cause.stack phải còn khung goiApi');

  const xem = inspect(loiMoi);
  const coCauseTrongInspect = xem.includes('[cause]') && xem.includes('HTTP 503 ở /api/orders/42');
  in_('util.inspect', `in ra có "[cause]" kèm lỗi gốc: ${coCauseTrongInspect}`);
  kiem(coCauseTrongInspect, 'util.inspect (console.log của Node) phải in cả chuỗi cause');

  const nhan = serverNhan(JSON.stringify({ error: loiMoi }));
  in_('gửi bằng JSON.stringify', `server nhận: ${JSON.stringify(nhan)}`);
  kiem(JSON.stringify(nhan) === '{"error":{}}', 'có cause nhưng JSON.stringify vẫn phải ra {}');
}

// ---------- 3. Cách sửa hiển nhiên: replacer là Object.getOwnPropertyNames(err) ----------
{
  const goc = new HttpError('HTTP 503 ở /api/orders/42', { cause: { url: '/api/orders/42', traceId: 'abc' } }, 503);
  const boc = new Error('Không tải được đơn hàng', { cause: goc });
  const nhan = serverNhan(JSON.stringify(boc, Object.getOwnPropertyNames(boc)));
  const khoaTren = Object.keys(nhan).sort().join(',');
  in_('replacer getOwnPropertyNames', `khóa tầng trên: ${khoaTren}; có name: ${'name' in nhan}; cause.status: ${nhan.cause?.status}; cause.cause: ${JSON.stringify(nhan.cause?.cause)}`);
  kiem(!('name' in nhan), 'replacer getOwnPropertyNames phải làm mất name của lỗi tầng trên (name nằm ở prototype)');
  kiem(nhan.cause && nhan.cause.status === undefined, 'replacer chỉ lấy tên khóa của tầng trên, nên status của cause phải bị mất');
  kiem(JSON.stringify(nhan.cause?.cause) === '{}', 'cause là object thường thì url và traceId phải bị mất, còn {}');

  const a = new Error('A');
  const b = new Error('B', { cause: a });
  a.cause = b; // vòng lặp: A → B → A
  let loiVong = null;
  try {
    JSON.stringify(a, Object.getOwnPropertyNames(a));
  } catch (e) {
    loiVong = e;
  }
  const anToan = serializeError(a);
  in_('cause vòng lặp', `replacer: ${loiVong?.name}; serializeError: ${JSON.stringify(anToan.cause.cause)}`);
  kiem(loiVong instanceof TypeError, 'cause vòng lặp phải làm JSON.stringify ném TypeError');
  kiem(anToan.cause.cause === '[Vòng lặp]', 'serializeError phải chặn vòng lặp');
}

// ---------- 4. serializeError giữ đủ chuỗi lỗi ----------
{
  const nhan = serverNhan(JSON.stringify({ error: serializeError(loiMoi) }));
  const e = nhan.error;
  in_('serializeError', `name: ${e.name}; message: "${e.message}"; cause.name: ${e.cause?.name}; cause.status: ${e.cause?.status}; cause.stack có goiApi: ${e.cause?.stack?.includes('goiApi')}`);
  kiem(e.name === 'Error' && e.message === 'Không tải được đơn hàng', 'serializeError phải giữ name và message tầng trên');
  kiem(e.stack?.includes('layDonHangMoi'), 'serializeError phải giữ stack tầng trên');
  kiem(e.cause?.name === 'HttpError' && e.cause?.status === 503, 'serializeError phải giữ name và status của cause');
  kiem(e.cause?.stack?.includes('goiApi'), 'serializeError phải giữ stack gốc ở cause');
}

// ---------- 5. Lỗi gộp: Promise.any và allSettled ----------
{
  const mirrors = ['cdn-a', 'cdn-b', 'cdn-c'];
  let agg;
  try {
    await Promise.any(mirrors.map((m, i) => new Promise((_, rej) => setTimeout(() => rej(new Error(`${m} lỗi`)), 30 - i * 10))));
  } catch (e) {
    agg = e;
  }
  const lyDo = agg.errors.map((x) => x.message);
  in_('Promise.any', `${agg.name}: "${agg.message}"; errors: ${JSON.stringify(lyDo)}; JSON.stringify: ${JSON.stringify(agg)}`);
  kiem(agg instanceof AggregateError, 'Promise.any tất cả reject phải ra AggregateError');
  kiem(JSON.stringify(lyDo) === '["cdn-a lỗi","cdn-b lỗi","cdn-c lỗi"]', 'errors phải theo thứ tự đầu vào, không theo thứ tự reject');
  kiem(JSON.stringify(agg) === '{}', 'AggregateError qua JSON.stringify cũng phải ra {}');

  const ketQua = await Promise.allSettled([
    Promise.resolve('kpi'),
    goiApi('/api/news'),
    Promise.reject(new TypeError('Failed to fetch')),
  ]);
  const hong = ketQua.filter((r) => r.status === 'rejected').map((r) => r.reason);
  const gop = new AggregateError(hong, `${hong.length}/${ketQua.length} khối không tải được`);
  const nhan = serverNhan(JSON.stringify(serializeError(gop)));
  in_('allSettled → AggregateError', `server nhận: "${nhan.message}", errors: ${JSON.stringify(nhan.errors.map((x) => `${x.name}${x.status ? ' ' + x.status : ''}`))}`);
  kiem(nhan.name === 'AggregateError' && nhan.errors.length === 2, 'AggregateError tự tạo phải giữ 2 lỗi');
  kiem(nhan.errors[0].name === 'HttpError' && nhan.errors[0].status === 503 && nhan.errors[1].name === 'TypeError', 'từng lỗi trong errors phải giữ name và status');
}

// ---------- 6. structuredClone (postMessage) với lỗi tùy biến và AggregateError ----------
{
  const goc = new HttpError('HTTP 503 ở /api/orders/42', { cause: new TypeError('Failed to fetch') }, 503);
  const c = structuredClone(goc);
  in_('structuredClone HttpError', `name: ${c.name}; message: "${c.message}"; status: ${c.status}; instanceof HttpError: ${c instanceof HttpError}; cause: ${c.cause?.name}: ${c.cause?.message}; có stack: ${typeof c.stack === 'string'}`);
  kiem(c.name === 'Error' && c.message === goc.message, 'name không thuộc danh sách chuẩn phải thành Error, message giữ nguyên');
  kiem(c.status === undefined && !(c instanceof HttpError), 'structuredClone phải làm mất status và class');

  const agg = new AggregateError([new Error('a'), new RangeError('b')], 'gộp');
  const ca = structuredClone(agg);
  in_('structuredClone AggregateError', `name: ${ca.name}; message: "${ca.message}"; errors: ${ca.errors}`);
  kiem(ca.name === 'Error' && ca.errors === undefined, 'structuredClone AggregateError (Node) phải thành Error và mất errors');
}

// ---------- 7. Giới hạn số khung của stack ----------
{
  in_('Error.stackTraceLimit', String(Error.stackTraceLimit));
  kiem(Error.stackTraceLimit === 10, `Error.stackTraceLimit mặc định phải là 10, nhận ${Error.stackTraceLimit}`);
}

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log(
  '✓ Repro js-20 đạt kỳ vọng: JSON.stringify một Error ra {}; bọc không cause mất stack gốc, có cause thì giữ; replacer getOwnPropertyNames mất name, status của cause và ném TypeError khi vòng lặp; serializeError giữ đủ chuỗi; Promise.any ra AggregateError có errors theo thứ tự đầu vào; structuredClone mất class, status và errors',
);
