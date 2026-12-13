import { User, laAdmin } from '../models/user.mjs';

const b = new User('Binh');
export const trang = `ho-so: ${b.ten}, laAdmin=${await laAdmin(b)}`;
