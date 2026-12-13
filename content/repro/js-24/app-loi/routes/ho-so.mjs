// Route /ho-so: import thẳng file user.mjs, không qua barrel.
import { User } from '../models/user.mjs';

export const trang = `ho-so: ${new User('Binh').moTa()}`;
