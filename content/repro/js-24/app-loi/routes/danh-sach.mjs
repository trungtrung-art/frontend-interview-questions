// Route /danh-sach: import qua barrel.
import { Admin, User } from '../models/index.mjs';

export const trang = `danh-sach: ${new Admin('An').moTa()}, ${new User('Binh').moTa()}`;
