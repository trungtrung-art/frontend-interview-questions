// Repro js-01: chuỗi Promise không nhường lượt cho task khác.
// Chạy: cd content/repro/js-01 && node run.mjs   (hoặc npm run repro từ gốc dự án)
// Tự kiểm tra: đúng kỳ vọng thì thoát 0, sai thì in "✗ …" và thoát 1.
//
// Ý tưởng: một "ticker" setTimeout tự lặp lại đóng vai các task khác của event loop
// (ở trình duyệt là task vẽ khung hình, xử lý click…). Ta xử lý cùng một danh sách theo ba cách
// và đếm ticker được chạy bao nhiêu lần TRONG LÚC đang xử lý.

const SO_MUC = 20_000; // số phần tử trong danh sách
const CO_LO = 500; // số phần tử mỗi lô ở cách chia nhỏ bằng setTimeout

/** Việc CPU tất định cho một phần tử (không phụ thuộc thời gian máy). */
function xuLy(i) {
  let h = i;
  for (let k = 0; k < 300; k++) h = (h * 31 + k) % 1_000_003;
  return h;
}

/** Chạy một cách xử lý, đếm số lần ticker chạy chen vào giữa. */
async function doCach(ten, chay) {
  let dangChay = true;
  let soTick = 0;
  const tick = () => {
    if (!dangChay) return;
    soTick++;
    setTimeout(tick, 0);
  };
  setTimeout(tick, 0); // task khác đã xếp hàng TRƯỚC khi bắt đầu xử lý

  const t0 = performance.now();
  const tong = await chay();
  const ms = performance.now() - t0;
  dangChay = false;

  // Chờ một vòng timer để ticker (nếu còn treo) chạy và tự dừng.
  await new Promise((r) => setTimeout(r, 5));
  return { ten, tong, soTick, ms };
}

// Cách A: chuỗi .then(), mỗi phần tử một microtask.
const chuoiThen = () => {
  let tong = 0;
  let p = Promise.resolve();
  for (let i = 0; i < SO_MUC; i++) p = p.then(() => { tong += xuLy(i); });
  return p.then(() => tong);
};

// Cách B: async/await, await mỗi phần tử "cho khỏi chặn UI".
const asyncAwait = async () => {
  let tong = 0;
  for (let i = 0; i < SO_MUC; i++) {
    await null; // phần còn lại chạy trong một microtask mới, không phải task mới
    tong += xuLy(i);
  }
  return tong;
};

// Cách C: chia lô, sau mỗi lô nhường lượt bằng setTimeout (task mới).
const chiaSetTimeout = async () => {
  let tong = 0;
  for (let i = 0; i < SO_MUC; i++) {
    tong += xuLy(i);
    if ((i + 1) % CO_LO === 0) await new Promise((r) => setTimeout(r, 0));
  }
  return tong;
};

const kq = [];
kq.push(await doCach('A: chuỗi .then()', chuoiThen));
kq.push(await doCach('B: await mỗi phần tử', asyncAwait));
kq.push(await doCach(`C: chia lô ${CO_LO}, nhường bằng setTimeout`, chiaSetTimeout));

for (const r of kq) {
  console.log(`[${r.ten}] ticker chen vào ${r.soTick} lần, xử lý ${SO_MUC} phần tử mất ${r.ms.toFixed(1)} ms`);
}

const loi = [];
const [a, b, c] = kq;
if (!(a.tong === b.tong && b.tong === c.tong)) loi.push('ba cách cho tổng khác nhau, phép xử lý không tương đương');
if (a.soTick !== 0) loi.push(`cách A cho ticker chen vào ${a.soTick} lần, kỳ vọng 0`);
if (b.soTick !== 0) loi.push(`cách B cho ticker chen vào ${b.soTick} lần, kỳ vọng 0`);
const soLo = SO_MUC / CO_LO;
if (c.soTick < 5) loi.push(`cách C chỉ cho ticker chen vào ${c.soTick} lần (${soLo} lô), kỳ vọng ít nhất 5`);

if (loi.length > 0) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log('✓ Repro js-01 đạt kỳ vọng: microtask (then/await) không nhường lượt cho task khác, chỉ nhường bằng task mới (setTimeout) mới cho task khác chạy chen vào');
