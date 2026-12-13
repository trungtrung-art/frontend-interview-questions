// Trong thư mục models, import thẳng file anh em, không đi vòng qua barrel.
import { User } from './user.mjs';

export class Admin extends User {
  get vaiTro() {
    return 'admin';
  }
}

export function laAdmin(u) {
  return u instanceof Admin;
}
