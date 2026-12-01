export const meta = {
  name: 'd2-lo',
  description: 'D2: viết và kiểm một lô câu ôn phỏng vấn (viết, rồi kiểm sự thật song song với nhà tuyển dụng; tối đa 2 vòng sửa)',
  whenToUse: 'Chạy một lô câu D2 sau khi bản đồ đã được duyệt. args: { lo, mang, ids, ngay }',
  phases: [
    { title: 'Viết', detail: 'agent viết câu, repro, thuật ngữ nháp; tự chạy npm run kiem-cau' },
    { title: 'Kiểm', detail: 'kiểm sự thật và nhà tuyển dụng chạy song song, không thấy báo cáo của nhau; đối chiếu trích dẫn với file câu, không hợp lệ thì làm lại một lần' },
  ],
}

// Kịch bản điều phối một lô (spec D2 mục 8). Workflow không đọc được file, nên:
// - prompt của từng vai nằm ở docs/superpowers/d2/prompt-*.md, agent tự đọc theo đường dẫn;
// - schema chép nguyên văn từ docs/superpowers/d2/schema-*.json (scripts/d2/prompts.test.ts kiểm hai bản khớp nhau).
// args: { lo: 1, mang: 'react', ids: ['react-01', …], ngay: 'YYYY-MM-DD' }

const SCHEMA_VIET = /*BEGIN schema-viet.json*/{"type":"object","properties":{"id":{"type":"string"},"vong":{"type":"integer","minimum":0,"maximum":2},"fileCau":{"type":"string"},"thuMucRepro":{"type":"string"},"fileTuVungNhap":{"type":"string"},"kiemCauDat":{"type":"boolean"},"kiemCauOutput":{"type":"string"},"reproDat":{"type":"boolean"},"tomTatSua":{"type":"string"}},"required":["id","vong","fileCau","thuMucRepro","fileTuVungNhap","kiemCauDat","kiemCauOutput","reproDat","tomTatSua"],"additionalProperties":false}/*END*/
const SCHEMA_KIEM = /*BEGIN schema-kiem.json*/{"type":"object","properties":{"id":{"type":"string"},"vong":{"type":"integer","minimum":0,"maximum":2},"bangChungDaKiem":{"type":"array","minItems":1,"items":{"type":"object","properties":{"id":{"type":"string","pattern":"^e[0-9]+$"},"loai":{"type":"string","enum":["nguon","chay","chua-kiem"]},"moDuoc":{"type":"boolean"},"trich":{"type":"string"}},"required":["id","loai","moDuoc","trich"],"additionalProperties":false}},"khangDinh":{"type":"array","minItems":1,"items":{"type":"object","properties":{"stt":{"type":"integer","minimum":1},"ngonNgu":{"type":"string","enum":["vi","en"]},"dong":{"type":"integer","minimum":1},"trichBai":{"type":"string","minLength":1},"bangChung":{"type":"string"},"doiUng":{"type":"integer","minimum":0},"ketQua":{"type":"string","enum":["DAT","SAI","THIEU_NGUON","LECH_VI_EN"]},"nguon":{"type":"string"},"trichNguon":{"type":"string"},"lyDo":{"type":"string"},"deXuat":{"type":"string"}},"required":["stt","ngonNgu","dong","trichBai","bangChung","doiUng","ketQua","nguon","trichNguon","lyDo","deXuat"],"additionalProperties":false}},"phienBan":{"type":"array","items":{"type":"object","properties":{"trichBai":{"type":"string"},"vanDe":{"type":"string"},"nguonHienHanh":{"type":"string","pattern":"^https://"}},"required":["trichBai","vanDe","nguonHienHanh"],"additionalProperties":false}},"ketLuan":{"type":"string","enum":["DAT","TRUOT"]},"tomTat":{"type":"string"}},"required":["id","vong","bangChungDaKiem","khangDinh","phienBan","ketLuan","tomTat"],"additionalProperties":false}/*END*/
const SCHEMA_CHAM = /*BEGIN schema-cham.json*/{"type":"object","properties":{"id":{"type":"string"},"vong":{"type":"integer","minimum":0,"maximum":2},"tieuChi":{"type":"array","minItems":6,"maxItems":6,"items":{"type":"object","properties":{"so":{"type":"integer","minimum":1,"maximum":6},"ten":{"type":"string"},"diem":{"type":"integer","minimum":1,"maximum":4},"canCu":{"type":"array","minItems":1,"items":{"type":"string","minLength":1}},"diemYeu":{"type":"array","minItems":1,"items":{"type":"object","properties":{"trich":{"type":"string","minLength":1},"giaiThich":{"type":"string","minLength":1}},"required":["trich","giaiThich"],"additionalProperties":false}},"lyDo":{"type":"string"}},"required":["so","ten","diem","canCu","diemYeu","lyDo"],"additionalProperties":false}},"hoiDon":{"type":"array","minItems":3,"maxItems":3,"items":{"type":"object","properties":{"cauHoi":{"type":"string","minLength":1},"traLoiDuoc":{"type":"boolean"},"doanTraLoi":{"type":"string","minLength":1}},"required":["cauHoi","traLoiDuoc","doanTraLoi"],"additionalProperties":false}},"coDo":{"type":"array","items":{"type":"object","properties":{"loai":{"type":"string","enum":["bia-giai-thoai-hoac-so-lieu","loi-thoi","lac-de","lech-vi-en"]},"trichBai":{"type":"string"},"giaiThich":{"type":"string"}},"required":["loai","trichBai","giaiThich"],"additionalProperties":false}},"canSua":{"type":"array","items":{"type":"object","properties":{"viTri":{"type":"string"},"viec":{"type":"string"}},"required":["viTri","viec"],"additionalProperties":false}},"tongDiem":{"type":"integer","minimum":6,"maximum":24},"ketLuan":{"type":"string","enum":["DAT","TRUOT"]}},"required":["id","vong","tieuChi","hoiDon","coDo","canSua","tongDiem","ketLuan"],"additionalProperties":false}/*END*/

const MAX_SONG_SONG = 5
const MAX_VONG_SUA = 2
// CHƯA KIỂM khi chạy thật (kiểm ở lô đầu; sai thì sửa hằng số này rồi chạy lại scripts/d2/prompts.test.ts):
// (1) MODEL: tài liệu workflow-authoring chỉ nói `model` là chuỗi ghi đè model và mặc định (bỏ trống) là kế thừa
//     model của phiên chính; chưa thấy ghi rõ alias 'opus' được nhận. Nếu bị từ chối, đặt MODEL = undefined
//     (kế thừa phiên chính, chạy phiên bằng Opus) hoặc dùng đúng mã model.
// (2) AGENT_TYPE: 'general-purpose' được tra từ cùng danh mục với tool Agent; danh mục hiện liệt kê nó có mọi tool
//     (nên có WebFetch, WebSearch, Bash), nhưng chưa chạy thử trong Workflow. Agent viết bắt buộc cần Bash
//     (npm run kiem-cau, node run.mjs) và WebFetch; thiếu thì cả lô vô nghĩa.
// (3) scriptPath: tài liệu nói workflow() và Workflow({scriptPath}) chạy được file script đã ghi; chưa thử với file
//     nằm trong repo (docs/superpowers/d2/lo.workflow.js). Nếu không được, chép file sang chỗ Workflow tự lưu.
const MODEL = 'opus'
const AGENT_TYPE = 'general-purpose'
const PROMPT_DIR = 'docs/superpowers/d2'
const REPO = 'd:\\Data\\Tài liệu ôn tập\\frontend-interview-questions'
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

if (
  !args ||
  !SLUG.test(String(args.mang)) ||
  !Array.isArray(args.ids) ||
  args.ids.length === 0 ||
  !args.ids.every((x) => SLUG.test(String(x))) ||
  !/^\d{4}-\d{2}-\d{2}$/.test(String(args.ngay))
) {
  throw new Error('args phải có dạng { lo: 1, mang: "react", ids: ["react-01", …], ngay: "YYYY-MM-DD" }')
}
const { lo, mang, ids, ngay } = args
if (ids.length > 10) log(`Cảnh báo: lô có ${ids.length} câu, spec D2 mục 8 đặt 10 câu mỗi lô`)
const FILE_BAN_DO = `content/ban-do/${mang}.yaml`

/** Lời giao việc: agent tự đọc file prompt rồi thay biến. */
function giaoViec(tenPrompt, bien, phuLuc) {
  const dong = Object.entries(bien)
    .map(([k, v]) => `- {{${k}}} = ${v}`)
    .join('\n')
  return [
    `Repo: ${REPO} (Windows; lệnh shell dùng Bash POSIX, đặt đường dẫn trong ngoặc kép).`,
    `Đọc file ${PROMPT_DIR}/${tenPrompt}. Đó là toàn bộ chỉ dẫn cho vai của bạn; phần trích dẫn đầu file (dòng bắt đầu bằng >) dành cho người điều phối.`,
    'Thay các biến như sau rồi làm đúng theo chỉ dẫn:',
    dong,
    phuLuc || '',
  ].join('\n')
}

function danhGiaKiem(k) {
  if (!k) return { dat: false, dem: {}, tomTat: 'agent kiểm sự thật không trả kết quả' }
  const khongDat = k.khangDinh.filter((x) => x.ketQua !== 'DAT')
  const dat = khongDat.length === 0 && k.phienBan.length === 0
  if ((k.ketLuan === 'DAT') !== dat) log(`${k.id}: ketLuan của vai kiểm (${k.ketLuan}) khác kết quả tính lại; dùng kết quả tính lại`)
  const dem = {}
  for (const x of k.khangDinh) dem[x.ketQua] = (dem[x.ketQua] || 0) + 1
  return { dat, dem, tomTat: `${k.khangDinh.length} khẳng định ${JSON.stringify(dem)}, ${k.phienBan.length} lỗi phiên bản` }
}

function danhGiaCham(c) {
  if (!c) return { dat: false, tong: 0, diem: [], coDo: [], tomTat: 'agent nhà tuyển dụng không trả kết quả' }
  const theoSo = [...c.tieuChi].sort((a, b) => a.so - b.so)
  const duSo = theoSo.map((t) => t.so).join(',') === '1,2,3,4,5,6'
  const diem = theoSo.map((t) => t.diem)
  const tong = diem.reduce((a, b) => a + b, 0)
  const coDo = c.coDo.map((x) => x.loai)
  const dat = duSo && tong >= 20 && Math.min(...diem) >= 3 && coDo.length === 0
  if (c.tongDiem !== tong) log(`${c.id}: tongDiem ghi ${c.tongDiem} nhưng tổng thật là ${tong}; dùng tổng thật`)
  if ((c.ketLuan === 'DAT') !== dat) log(`${c.id}: ketLuan của nhà tuyển dụng (${c.ketLuan}) khác kết quả tính lại; dùng kết quả tính lại`)
  const tomTat = `${tong}/24 [${diem.join(' ')}]${coDo.length ? ` cờ đỏ: ${coDo.join(', ')}` : ''}${duSo ? '' : ' (thiếu hoặc lặp tiêu chí)'}`
  return { dat, tong, diem, coDo, tomTat }
}

// Đối chiếu báo cáo với file câu. Kịch bản không đọc được file, nên giao cho một agent chạy lệnh tất định
// `npm run d2 -- doi-chieu <id>` (scripts/d2/doi-chieu.ts) và trả lại đúng JSON lệnh in ra.
// CHƯA KIỂM khi chạy thật: `type: ['array', 'null']` (JSON Schema hợp lệ) có được lớp StructuredOutput nhận không.
// Nếu không, đổi lệnh doi-chieu in [] thay cho null và thêm hai trường boolean coFileKiem/coFileCham.
const SCHEMA_DOI_CHIEU = {
  type: 'object',
  properties: {
    kiem: { type: ['array', 'null'], items: { type: 'string' } },
    cham: { type: ['array', 'null'], items: { type: 'string' } },
  },
  required: ['kiem', 'cham'],
  additionalProperties: false,
}

function giaoDoiChieu(id) {
  return [
    `Repo: ${REPO} (Windows; lệnh shell dùng Bash POSIX).`,
    'Ở thư mục gốc repo, chạy đúng lệnh sau:',
    `npm run d2 -- doi-chieu ${id}`,
    'Lệnh in một dòng JSON dạng {"kiem": [...] | null, "cham": [...] | null}. Trả về đúng object đó, không sửa, không thêm, không bớt phần tử nào.',
    'Lệnh thoát 1 khi có lỗi đối chiếu; đó là kết quả bình thường, vẫn trả JSON. Không sửa file nào. Không git add/commit/push.',
  ].join('\n')
}

/** Lỗi khiến báo cáo kiểm không hợp lệ: lỗi đối chiếu với file câu, cộng khẳng định DAT với nguồn mà trichNguon rỗng. */
function loiKiem(id, k, dcKiem) {
  const loi = dcKiem === null ? [`chưa ghi content/.nhap/kiem-${id}.json`] : [...dcKiem]
  const loai = new Map(k.bangChungDaKiem.map((x) => [x.id, x.loai]))
  for (const x of k.khangDinh) {
    if (x.ketQua === 'DAT' && loai.get(x.bangChung) === 'nguon' && !x.trichNguon.trim()) {
      loi.push(`khangDinh ${x.stt}: DAT với bằng chứng nguồn ${x.bangChung} nhưng trichNguon rỗng`)
    }
  }
  return loi
}

/** Lỗi khiến phiếu chấm không hợp lệ: lỗi đối chiếu với file câu, cộng điểm tiêu chí 5 lệch số câu hỏi dồn trả lời được. */
function loiCham(id, c, dcCham) {
  const loi = dcCham === null ? [`chưa ghi content/.nhap/cham-${id}.json`] : [...dcCham]
  const n = c.hoiDon.filter((h) => h.traLoiDuoc).length
  const t5 = c.tieuChi.find((t) => t.so === 5)
  const d5 = t5 ? t5.diem : 0
  const hop = n === 3 ? d5 === 4 : n === 2 ? d5 <= 3 : d5 <= 2
  if (!hop) loi.push(`tiêu chí 5 được ${d5} điểm nhưng trả lời được ${n}/3 câu hỏi dồn (3/3 → 4; 2/3 → tối đa 3; 1/3 hoặc 0/3 → tối đa 2)`)
  return loi
}

function phuLucLai(loi) {
  return [
    'Lần trước bạn nộp không hợp lệ vì các lỗi dưới đây (kịch bản đối chiếu với file câu). Làm lại từ đầu theo prompt, ghi đè file kết quả, và tránh đúng các lỗi này:',
    ...loi.map((x) => `- ${x}`),
  ].join('\n')
}

/**
 * Chạy hai vai kiểm song song, đối chiếu, và cho vai nào nộp không hợp lệ làm lại đúng một lần.
 * Trả { kiem, cham } hợp lệ (có thể null nếu agent chết), hoặc { khongHopLe } / { loi }.
 */
async function kiemVaCham(id, vong, viecKiem, viecCham) {
  const chayKiem = (lai, phuLuc) =>
    agent(giaoViec('prompt-kiem.md', viecKiem, phuLuc), {
      label: `Kiểm sự thật ${id} · vòng ${vong}${lai ? ' · lại' : ''}`,
      phase: 'Kiểm',
      schema: SCHEMA_KIEM,
      model: MODEL,
      agentType: AGENT_TYPE,
    })
  const chayCham = (lai, phuLuc) =>
    agent(giaoViec('prompt-nha-tuyen-dung.md', viecCham, phuLuc), {
      label: `Nhà tuyển dụng ${id} · vòng ${vong}${lai ? ' · lại' : ''}`,
      phase: 'Kiểm',
      schema: SCHEMA_CHAM,
      model: MODEL,
      agentType: AGENT_TYPE,
    })
  const doiChieu = (lai) =>
    agent(giaoDoiChieu(id), {
      label: `Đối chiếu ${id} · vòng ${vong}${lai ? ' · lại' : ''}`,
      phase: 'Kiểm',
      schema: SCHEMA_DOI_CHIEU,
      effort: 'low',
      agentType: AGENT_TYPE,
    })

  let [kiem, cham] = await parallel([() => chayKiem(false), () => chayCham(false)])
  for (const lai of [false, true]) {
    const dc = await doiChieu(lai)
    if (!dc) return { loi: 'agent đối chiếu không trả kết quả' }
    const lk = kiem ? loiKiem(id, kiem, dc.kiem) : []
    const lc = cham ? loiCham(id, cham, dc.cham) : []
    if (lk.length === 0 && lc.length === 0) return { kiem, cham }
    log(`${id} vòng ${vong}: báo cáo không hợp lệ${lai ? ' sau khi làm lại' : ''} (kiểm ${lk.length} lỗi, chấm ${lc.length} lỗi)`)
    if (lai) return { khongHopLe: { kiem: lk, cham: lc } }
    ;[kiem, cham] = await parallel([
      () => (lk.length ? chayKiem(true, phuLucLai(lk)) : Promise.resolve(kiem)),
      () => (lc.length ? chayCham(true, phuLucLai(lc)) : Promise.resolve(cham)),
    ])
  }
}

async function xuLyCau(id) {
  const bien = {
    ID: id,
    MANG: mang,
    FILE_BAN_DO,
    FILE: `content/cau-hoi/${mang}/${id}.md`,
    THU_MUC_REPRO: `content/repro/${id}`,
    FILE_NHAP_TU_VUNG: `content/.nhap/tu-vung-${id}.yaml`,
    FILE_GHI_CHU: `content/.nhap/viet-${id}.md`,
    CUNG_LO: ids.filter((x) => x !== id).join(', ') || '(không có)',
    NGAY: ngay,
  }
  const lichSu = []
  let baoCao = '{}'
  let cuoi = { k: null, c: null }
  // Báo cáo của lượt kiểm gần nhất; giữ lại khi vòng sau trượt kiem-cau để người viết không mất phản hồi.
  let truoc = { kiem: null, cham: null }

  for (let vong = 0; vong <= MAX_VONG_SUA; vong++) {
    const viet = await agent(
      giaoViec('prompt-viet.md', { ...bien, VONG: vong, BAO_CAO: '(khối JSON ngay dưới đây)' }, '```json\n' + baoCao + '\n```'),
      { label: `Viết ${id} · vòng ${vong}`, phase: 'Viết', schema: SCHEMA_VIET, model: MODEL, agentType: AGENT_TYPE },
    )
    if (!viet) return { id, trangThai: 'loi', soVongSua: vong, lyDo: 'agent viết không trả kết quả', lichSu }
    if (!viet.kiemCauDat || !viet.reproDat) {
      lichSu.push({ vong, viet: 'kiem-cau hoặc repro chưa qua' })
      baoCao = JSON.stringify(
        {
          kiemCau: viet.kiemCauOutput,
          reproDat: viet.reproDat,
          ghiChu: 'Bài nộp chưa qua npm run kiem-cau hoặc repro chưa thoát 0; sửa cho qua trước. kiemSuThatTruoc và phieuChamTruoc là báo cáo của lượt kiểm gần nhất (null nếu chưa có), vẫn phải xử lý.',
          kiemSuThatTruoc: truoc.kiem,
          phieuChamTruoc: truoc.cham,
        },
        null,
        2,
      )
      continue
    }

    const viecKiem = { ID: id, FILE: bien.FILE, FILE_KET_QUA: `content/.nhap/kiem-${id}.json`, VONG: vong, NGAY: ngay }
    const viecCham = { ID: id, FILE: bien.FILE, FILE_BAN_DO, FILE_KET_QUA: `content/.nhap/cham-${id}.json`, VONG: vong, NGAY: ngay }
    const r = await kiemVaCham(id, vong, viecKiem, viecCham)
    if (r.loi) return { id, trangThai: 'loi', soVongSua: vong, lyDo: r.loi, lichSu }
    if (r.khongHopLe) {
      lichSu.push({ vong, khongHopLe: r.khongHopLe })
      return {
        id,
        trangThai: 'can-nguoi-quyet',
        soVongSua: vong,
        lyDo: 'báo cáo kiểm hoặc phiếu chấm vẫn không hợp lệ sau khi làm lại một lần',
        loiDoiChieu: r.khongHopLe,
        lichSu,
      }
    }
    const { kiem, cham } = r
    truoc = { kiem, cham }
    const k = danhGiaKiem(kiem)
    const c = danhGiaCham(cham)
    cuoi = { k, c }
    lichSu.push({ vong, kiem: k.tomTat, cham: c.tomTat })
    log(`${id} vòng ${vong}: kiểm ${k.dat ? 'ĐẠT' : 'TRƯỢT'} (${k.tomTat}); chấm ${c.dat ? 'ĐẠT' : 'TRƯỢT'} (${c.tomTat})`)
    if (k.dat && c.dat) {
      return { id, trangThai: 'xong', soVongSua: vong, tongDiem: c.tong, diem: c.diem, coDo: [], kiem: k.dem, lichSu }
    }
    baoCao = JSON.stringify({ kiemSuThat: kiem, phieuCham: cham }, null, 2)
  }
  return {
    id,
    trangThai: 'can-nguoi-quyet',
    soVongSua: MAX_VONG_SUA,
    tongDiem: cuoi.c ? cuoi.c.tong : 0,
    diem: cuoi.c ? cuoi.c.diem : [],
    coDo: cuoi.c ? cuoi.c.coDo : [],
    kiem: cuoi.k ? cuoi.k.dem : {},
    lichSu,
  }
}

/** Chạy fn cho từng phần tử, tối đa n phần tử cùng lúc, giữ thứ tự kết quả. */
async function chayGioiHan(items, n, fn) {
  const out = new Array(items.length).fill(null)
  let tiep = 0
  const tho = async () => {
    while (tiep < items.length) {
      const i = tiep++
      try {
        out[i] = await fn(items[i], i)
      } catch (e) {
        out[i] = { id: items[i], trangThai: 'loi', lyDo: String((e && e.message) || e) }
      }
    }
  }
  await parallel(Array.from({ length: Math.min(n, items.length) }, () => tho))
  return out
}

log(`Lô ${lo}: ${ids.length} câu mảng ${mang}, tối đa ${MAX_SONG_SONG} câu song song, tối đa ${MAX_VONG_SUA} vòng sửa`)
const ketQua = await chayGioiHan(ids, MAX_SONG_SONG, xuLyCau)
const dem = (t) => ketQua.filter((r) => r && r.trangThai === t).length
return {
  lo,
  mang,
  ngay,
  tongKet: { xong: dem('xong'), canNguoiQuyet: dem('can-nguoi-quyet'), loi: dem('loi') },
  ketQua,
}
