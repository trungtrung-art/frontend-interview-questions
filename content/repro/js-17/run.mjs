// Repro js-17: vì sao đo bộ nhớ ngoài production phải so theo tuổi phiên và lấy mẫu ngẫu nhiên.
// Mô phỏng tất định (PRNG có seed), không cần trình duyệt, không cần mạng.
// Chạy: cd content/repro/js-17 && node run.mjs  (đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1)

// --- PRNG tất định (mulberry32) ---
function taoRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const loi = [];
function kiem(dk, thongBao) {
  if (!dk) loi.push(thongBao);
}
const tron = (x, n = 1) => Number(x.toFixed(n));

// ============================================================================
// Phần 1. So hai phiên bản trong giờ đầu rollout.
// Bản cũ v1 rò 0,05 MB mỗi phút, bản mới v2 rò 0,15 MB mỗi phút (gấp ba).
// Phiên v1 đã mở lâu (tuổi phiên 0–480 phút), phiên v2 vừa được phát hành nên tuổi phiên chỉ 0–60 phút.
// Mỗi phiên lấy mẫu theo quá trình Poisson, trung bình 5 phút một mẫu.
// ============================================================================
const NEN_MB = 40; // phần nền chung
const CHU_KY_TB_PHUT = 5; // khoảng cách trung bình giữa hai mẫu

function moPhongPhien(rng, { roMbMoiPhut, tuoiToiDaPhut }) {
  const mau = [];
  const nenThietBi = rng() * 20; // khác nhau giữa các máy: 0–20 MB
  const tuoiHienTai = rng() * tuoiToiDaPhut; // phiên này đã mở bao lâu tới lúc xem dữ liệu
  let t = -Math.log(1 - rng()) * CHU_KY_TB_PHUT;
  while (t < tuoiHienTai) {
    const rangCua = rng() * 8; // răng cưa do GC: 0–8 MB rác chưa thu
    mau.push({ tuoi: t, mb: NEN_MB + nenThietBi + roMbMoiPhut * t + rangCua });
    t += -Math.log(1 - rng()) * CHU_KY_TB_PHUT;
  }
  return mau;
}

function thuThap(seed, cauHinh, soPhien) {
  const rng = taoRng(seed);
  const tatCa = [];
  for (let i = 0; i < soPhien; i++) tatCa.push(...moPhongPhien(rng, cauHinh));
  return tatCa;
}

const v1 = thuThap(17, { roMbMoiPhut: 0.05, tuoiToiDaPhut: 480 }, 2000);
const v2 = thuThap(71, { roMbMoiPhut: 0.15, tuoiToiDaPhut: 60 }, 2000);

const trungBinh = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
// Hồi quy tuyến tính mb theo tuổi phiên, trả độ dốc MB mỗi giờ.
function doDocMbMoiGio(mau) {
  const mx = trungBinh(mau.map((m) => m.tuoi));
  const my = trungBinh(mau.map((m) => m.mb));
  let tu = 0;
  let mauSo = 0;
  for (const m of mau) {
    tu += (m.tuoi - mx) * (m.mb - my);
    mauSo += (m.tuoi - mx) ** 2;
  }
  return (tu / mauSo) * 60;
}

const tbV1 = trungBinh(v1.map((m) => m.mb));
const tbV2 = trungBinh(v2.map((m) => m.mb));
console.log(
  `[gộp mọi mẫu] trung bình v1 = ${tron(tbV1)} MB (${v1.length} mẫu), v2 = ${tron(tbV2)} MB (${v2.length} mẫu)` +
    ` → nhìn một con số thì tưởng v2 tốn ít bộ nhớ hơn`,
);
kiem(tbV2 < tbV1, `✗ Kỳ vọng trung bình gộp của v2 thấp hơn v1 (thiên lệch tuổi phiên), nhưng v1=${tron(tbV1)}, v2=${tron(tbV2)}`);

const cung = (mau, tu, den) => mau.filter((m) => m.tuoi >= tu && m.tuoi < den);
const v1Gio1 = cung(v1, 0, 60);
const v2Gio1 = cung(v2, 0, 60);
const tbV1Gio1 = trungBinh(v1Gio1.map((m) => m.mb));
const tbV2Gio1 = trungBinh(v2Gio1.map((m) => m.mb));
console.log(
  `[cùng tuổi phiên 0–60 phút] trung bình v1 = ${tron(tbV1Gio1)} MB, v2 = ${tron(tbV2Gio1)} MB → v2 cao hơn ${tron(tbV2Gio1 - tbV1Gio1)} MB`,
);
kiem(tbV2Gio1 > tbV1Gio1, `✗ Kỳ vọng v2 cao hơn v1 khi so cùng tuổi phiên, nhưng v1=${tron(tbV1Gio1)}, v2=${tron(tbV2Gio1)}`);

const ddV1 = doDocMbMoiGio(v1Gio1);
const ddV2 = doDocMbMoiGio(v2Gio1);
console.log(
  `[độ dốc theo tuổi phiên, cùng cửa sổ 0–60 phút] v1 = ${tron(ddV1)} MB/giờ, v2 = ${tron(ddV2)} MB/giờ (đặt vào mô phỏng: 3 và 9)`,
);
kiem(Math.abs(ddV1 - 3) < 1, `✗ Độ dốc v1 phải gần 3 MB/giờ, đo được ${tron(ddV1)}`);
kiem(Math.abs(ddV2 - 9) < 1, `✗ Độ dốc v2 phải gần 9 MB/giờ, đo được ${tron(ddV2)}`);
kiem(ddV2 > 2 * ddV1, `✗ Độ dốc v2 phải lớn hơn gấp đôi v1, đo được v1=${tron(ddV1)}, v2=${tron(ddV2)}`);

// ============================================================================
// Phần 2. Lấy mẫu đều đặn so với lấy mẫu Poisson khi bộ nhớ có đỉnh theo chu kỳ.
// Mỗi 300 giây có một việc nền cấp phát thêm 40 MB trong 30 giây (10% thời gian).
// ============================================================================
const CHU_KY_DINH_S = 300;
const DO_DAI_DINH_S = 30;
const boNhoTai = (tGiay) => (tGiay % CHU_KY_DINH_S < DO_DAI_DINH_S ? 90 : 50);
const PHIEN_S = 2 * 3600;
const SO_PHIEN_2 = 1000;

function layMauDeuDan(lechPha) {
  let trungDinh = 0;
  let tong = 0;
  for (let p = 0; p < SO_PHIEN_2; p++) {
    for (let t = lechPha; t < PHIEN_S; t += CHU_KY_DINH_S) {
      tong++;
      if (boNhoTai(t) === 90) trungDinh++;
    }
  }
  return trungDinh / tong;
}

function layMauPoisson(seed) {
  const rng = taoRng(seed);
  let trungDinh = 0;
  let tong = 0;
  for (let p = 0; p < SO_PHIEN_2; p++) {
    const batDau = rng() * CHU_KY_DINH_S; // phiên mở ở thời điểm bất kỳ trong chu kỳ
    let t = -Math.log(1 - rng()) * CHU_KY_DINH_S;
    while (t < PHIEN_S) {
      tong++;
      if (boNhoTai(batDau + t) === 90) trungDinh++;
      t += -Math.log(1 - rng()) * CHU_KY_DINH_S;
    }
  }
  return trungDinh / tong;
}

// Lấy mẫu đều 300 giây, trang bắt đầu đo 100 giây sau khi việc nền chạy: luôn rơi ngoài đỉnh.
const deuNgoai = layMauDeuDan(100);
// Cùng chu kỳ nhưng lệch pha 10 giây: luôn rơi vào đỉnh.
const deuTrong = layMauDeuDan(10);
const poisson = layMauPoisson(2026);
const phanTram = (x) => `${tron(x * 100)}%`;
console.log(
  `[đỉnh 30 giây mỗi 300 giây = 10% thời gian] lấy mẫu đều 300 giây: thấy đỉnh ở ${phanTram(deuNgoai)} hoặc ${phanTram(deuTrong)} số mẫu tùy pha; ` +
    `lấy mẫu Poisson trung bình 300 giây: ${phanTram(poisson)}`,
);
kiem(deuNgoai === 0, `✗ Lấy mẫu đều lệch pha 100 giây phải không bao giờ thấy đỉnh, thấy ${phanTram(deuNgoai)}`);
kiem(deuTrong === 1, `✗ Lấy mẫu đều lệch pha 10 giây phải luôn thấy đỉnh, thấy ${phanTram(deuTrong)}`);
kiem(Math.abs(poisson - 0.1) < 0.02, `✗ Lấy mẫu Poisson phải thấy đỉnh ở khoảng 10% số mẫu, thấy ${phanTram(poisson)}`);

// ============================================================================
// Phần 3. Canary nhỏ: khoảng tin cậy của chênh lệch độ dốc phải bootstrap theo phiên, không theo mẫu.
// Mỗi người dùng rò một tốc độ khác nhau (0,5–1,5 lần tốc độ của phiên bản), nên các mẫu trong cùng
// một phiên tương quan với nhau. Mỗi nhóm 300 phiên, tuổi phiên 0–60 phút, chạy cùng lúc.
// ============================================================================
function thuThapTheoPhien(seed, roMbMoiPhut, soPhien) {
  const rng = taoRng(seed);
  const phien = [];
  for (let i = 0; i < soPhien; i++) {
    const heSo = 0.5 + rng(); // người dùng này rò nhanh hay chậm hơn trung bình
    const mau = moPhongPhien(rng, { roMbMoiPhut: roMbMoiPhut * heSo, tuoiToiDaPhut: 60 });
    if (mau.length > 0) phien.push(mau);
  }
  return phien;
}

function phanVi(xs, q) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(q * (s.length - 1))];
}

// Khoảng tin cậy 95% của (độ dốc canary − độ dốc đối chứng) bằng bootstrap.
// theoPhien = true: rút lại cả phiên. theoPhien = false: coi mọi mẫu là độc lập (sai).
function khoangTinCay(doiChung, canary, theoPhien, seed) {
  const rng = taoRng(seed);
  const rut = (phien) => {
    if (theoPhien) {
      const out = [];
      for (let i = 0; i < phien.length; i++) out.push(...phien[Math.floor(rng() * phien.length)]);
      return out;
    }
    const phang = phien.flat();
    const out = [];
    for (let i = 0; i < phang.length; i++) out.push(phang[Math.floor(rng() * phang.length)]);
    return out;
  };
  const chenh = [];
  for (let b = 0; b < 1000; b++) chenh.push(doDocMbMoiGio(rut(canary)) - doDocMbMoiGio(rut(doiChung)));
  return [phanVi(chenh, 0.025), phanVi(chenh, 0.975)];
}

const SO_PHIEN_3 = 300;
const doiChung = thuThapTheoPhien(101, 0.05, SO_PHIEN_3); // 3 MB/giờ
const canaryGiong = thuThapTheoPhien(202, 0.05, SO_PHIEN_3); // A/A: cùng tốc độ rò
const canaryRo = thuThapTheoPhien(303, 0.15, SO_PHIEN_3); // rò gấp ba: 9 MB/giờ
const chenhAA = doDocMbMoiGio(canaryGiong.flat()) - doDocMbMoiGio(doiChung.flat());
const ktPhienAA = khoangTinCay(doiChung, canaryGiong, true, 11);
const ktMauAA = khoangTinCay(doiChung, canaryGiong, false, 11);
const chenhAB = doDocMbMoiGio(canaryRo.flat()) - doDocMbMoiGio(doiChung.flat());
const ktPhienAB = khoangTinCay(doiChung, canaryRo, true, 12);
const rong = ([a, b]) => b - a;
const kt = ([a, b]) => `[${tron(a)}; ${tron(b)}]`;
console.log(
  `[canary nhỏ, ${SO_PHIEN_3} phiên mỗi nhóm] A/A cùng tốc độ rò: chênh độ dốc ${tron(chenhAA)} MB/giờ, ` +
    `khoảng tin cậy 95% bootstrap theo phiên ${kt(ktPhienAA)}, theo mẫu ${kt(ktMauAA)} (hẹp hơn ${tron(rong(ktPhienAA) / rong(ktMauAA))} lần)`,
);
console.log(
  `[canary nhỏ, ${SO_PHIEN_3} phiên mỗi nhóm] canary rò gấp ba: chênh độ dốc ${tron(chenhAB)} MB/giờ, khoảng tin cậy 95% theo phiên ${kt(ktPhienAB)}`,
);
kiem(ktPhienAA[0] < 0 && ktPhienAA[1] > 0, `✗ A/A: khoảng tin cậy theo phiên phải chứa 0, được ${kt(ktPhienAA)}`);
kiem(rong(ktPhienAA) > 1.3 * rong(ktMauAA), `✗ Bootstrap theo mẫu phải hẹp hơn hẳn bootstrap theo phiên, được ${kt(ktMauAA)} so với ${kt(ktPhienAA)}`);
kiem(ktPhienAB[0] > 0, `✗ Canary rò gấp ba: khoảng tin cậy theo phiên phải nằm hẳn trên 0, được ${kt(ktPhienAB)}`);

if (loi.length > 0) {
  for (const l of loi) console.log(l);
  process.exit(1);
}
console.log(
  '✓ Repro js-17 đạt kỳ vọng: gộp mọi mẫu che mất hồi quy, so cùng tuổi phiên và độ dốc thì thấy; lấy mẫu đều bị lệch pha, Poisson thì không',
);
