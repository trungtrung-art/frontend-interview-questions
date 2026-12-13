// "Cách sửa" hiển nhiên: thêm một import qua barrel lên TRƯỚC import thẳng user.mjs,
// để barrel kéo user.mjs được đánh giá trước admin.mjs. Chạy được, nhưng chỉ cho đúng entry này.
import { laAdmin } from '../models/index.mjs';
import { User } from '../models/user.mjs';

const b = new User('Binh');
export const trang = `ho-so: ${b.moTa()}, laAdmin=${laAdmin(b)}`;
