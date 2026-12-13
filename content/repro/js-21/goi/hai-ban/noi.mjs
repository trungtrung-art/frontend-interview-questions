// Cầu nối nằm trong phạm vi gói để nạp gói theo tên (self-reference), giống như một ứng dụng
// import gói còn một dependency require gói. import và require đi qua cùng "exports" của package.json.
import { createRequire } from 'node:module';

const TEN = 'thu-vien-hai-ban';
const require = createRequire(import.meta.url);

export const quaImport = () => import(TEN);
// Đường require đi qua plugin-log.cjs, đóng vai plugin ghi log viết bằng CommonJS.
export const quaRequire = () => require('./plugin-log.cjs');
export const fileQuaImport = () => import.meta.resolve(TEN);
export const fileQuaRequire = () => require.resolve(TEN);
