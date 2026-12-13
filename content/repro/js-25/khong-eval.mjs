// Tiến trình con của run.mjs: chạy với `node --disallow-code-generation-from-strings`,
// mô phỏng trang có CSP không cho 'unsafe-eval' (new Function bị chặn).
// In một dòng JSON cho run.mjs đọc.
import { performance } from 'node:perf_hooks';
import * as z from 'zod';

let chanNewFunction = false;
try {
  new Function('return 1');
} catch {
  chanNewFunction = true;
}

const SO_DON = 5000;
const data = Array.from({ length: SO_DON }, (_, i) => ({
  id: i,
  status: i % 2 ? 'paid' : 'shipped',
  total: 100000 + i,
  createdAt: '2026-12-01T10:00:00.000Z',
  customer: { name: `Khách ${i}`, email: `k${i}@vi.du` },
  items: [1, 2, 3].map((n) => ({ sku: `SKU-${i}-${n}`, qty: n, price: 10000 * n })),
  shippingAddress: { line1: `${i} Lê Lợi`, city: 'Huế', zip: '530000' },
  notes: `ghi chú ${i}`,
}));
const Ds = z.array(
  z.object({
    id: z.number(),
    status: z.enum(['paid', 'shipped']),
    total: z.number(),
    createdAt: z.string(),
    customer: z.object({ name: z.string(), email: z.string() }),
    items: z.array(z.object({ sku: z.string(), qty: z.number(), price: z.number() })),
    shippingAddress: z.object({ line1: z.string(), city: z.string(), zip: z.string() }),
    notes: z.string(),
  }),
);

function trungVi(fn) {
  fn();
  const lan = [];
  for (let i = 0; i < 7; i++) {
    const t0 = performance.now();
    fn();
    lan.push(performance.now() - t0);
  }
  lan.sort((a, b) => a - b);
  return lan[3];
}

const DsCompile = z.compile(Ds);
const hong = data.map((o, i) => (i === 4321 ? { ...o, customer: null } : o));
const rHong = DsCompile.safeParse(hong);
console.log(
  JSON.stringify({
    chanNewFunction,
    msSafeParse: trungVi(() => Ds.safeParse(data)),
    msCompileSafeParse: trungVi(() => DsCompile.safeParse(data)),
    compileVanDung: DsCompile.safeParse(data).success && !rHong.success && JSON.stringify(rHong.error.issues[0].path) === '[4321,"customer"]',
  }),
);
