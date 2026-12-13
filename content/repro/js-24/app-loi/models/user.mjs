// user.mjs cần Admin để biết một User có phải admin không, và lấy Admin qua barrel.
// Đây là cạnh tạo vòng: user.mjs -> index.mjs -> admin.mjs -> index.mjs -> user.mjs.
import { Admin } from './index.mjs';

(globalThis.thuTuDanhGia ??= []).push('user.mjs');

export class User {
  constructor(ten) {
    this.ten = ten;
  }
  moTa() {
    return `${this.ten} (${laAdmin(this) ? 'admin' : 'user'})`;
  }
}

export function laAdmin(u) {
  return u instanceof Admin;
}
