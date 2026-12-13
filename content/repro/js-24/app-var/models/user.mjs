// "Cách sửa" thứ hai: đổi `export class` thành `export var` để hết ReferenceError.
// var được khởi tạo bằng undefined lúc liên kết, nên lỗi chỉ đổi dạng.
import { Admin } from './index.mjs';

export var User = class User {
  constructor(ten) {
    this.ten = ten;
  }
  moTa() {
    return `${this.ten} (${laAdmin(this) ? 'admin' : 'user'})`;
  }
};

export function laAdmin(u) {
  return u instanceof Admin;
}
