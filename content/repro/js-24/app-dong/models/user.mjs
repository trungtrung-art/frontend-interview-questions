// Phá vòng bằng import động: import() không phải cạnh phụ thuộc tĩnh,
// nhưng hàm laAdmin thành bất đồng bộ và mọi chỗ gọi phải await.
export class User {
  constructor(ten) {
    this.ten = ten;
  }
}

export async function laAdmin(u) {
  const { Admin } = await import('./admin.mjs');
  return u instanceof Admin;
}
