// Cầu nối nạp gói theo tên bằng require (xem goi/hai-ban/noi.mjs).
import { createRequire } from 'node:module';

const TEN = 'thu-vien-co-tla';
const require = createRequire(import.meta.url);

export const quaImport = () => import(TEN);
export const quaRequire = () => require(TEN);
