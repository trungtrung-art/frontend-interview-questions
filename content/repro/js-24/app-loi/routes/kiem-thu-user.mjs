// Một file test đơn vị import thẳng user.mjs: là một entry khác, không có dòng import "vá" kia.
import { User } from '../models/user.mjs';

export const trang = `test: ${new User('Chi').moTa()}`;
