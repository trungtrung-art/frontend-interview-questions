// Wrapper ESM: không chứa logic, chỉ đặt tên export cho đúng đối tượng của bản CommonJS.
import cjs from './index.cjs';

export const LoiThuVien = cjs.LoiThuVien;
export const store = cjs.store;
export const lamViecLoi = cjs.lamViecLoi;
