// Đảo hướng phụ thuộc: User không cần biết Admin nữa.
// Lớp con tự khai vai trò của mình, nên user.mjs không còn import gì.
export class User {
  constructor(ten) {
    this.ten = ten;
  }
  get vaiTro() {
    return 'user';
  }
  moTa() {
    return `${this.ten} (${this.vaiTro})`;
  }
}
