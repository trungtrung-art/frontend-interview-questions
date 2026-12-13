// Cầu nối nạp gói theo tên bằng cả import lẫn require (xem goi/hai-ban/noi.mjs).
import { createRequire } from 'node:module';

const TEN = 'thu-vien-thuong-hieu';
const require = createRequire(import.meta.url);

export const quaImport = () => import(TEN);
export const quaRequire = () => require(TEN);
export const fileQuaImport = () => import.meta.resolve(TEN);
export const fileQuaRequire = () => require.resolve(TEN);
