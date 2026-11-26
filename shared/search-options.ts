import type { Options } from 'minisearch';
import { chuanHoaTuKhoa } from './normalize';

export interface SearchDoc {
  id: string;
  mang: string;
  tieuDeVi: string;
  noiDungVi: string;
  tieuDeEn: string;
  noiDungEn: string;
  tags: string;
}

/** Build và app PHẢI dùng chung cấu hình này, nếu không chỉ mục nạp lại sẽ tìm sai. */
export const SEARCH_OPTIONS: Options<SearchDoc> = {
  fields: ['tieuDeVi', 'noiDungVi', 'tieuDeEn', 'noiDungEn', 'tags'],
  storeFields: ['id', 'mang'],
  processTerm: (term) => chuanHoaTuKhoa(term),
  searchOptions: { boost: { tieuDeVi: 2, tieuDeEn: 2 }, prefix: true, fuzzy: 0.2 },
};
