// `extends User` chạy ngay lúc đánh giá thân module, nên User phải đã được khởi tạo.
import { User } from './index.mjs';

(globalThis.thuTuDanhGia ??= []).push('admin.mjs');

export class Admin extends User {}
