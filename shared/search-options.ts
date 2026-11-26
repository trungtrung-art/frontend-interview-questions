import type { Options } from 'minisearch';
import { chuanHoaTuKhoa } from './normalize';

export interface SearchDoc {
  id: string;
  mang: string;
  tieuDeVi: string;
  tieuDeEn: string;
  /** "Tình huống" + "Câu hỏi" — phần đề bài. */
  deBaiVi: string;
  deBaiEn: string;
  tags: string;
  /** Mọi mục còn lại (trừ sơ đồ) — phần đáp án. */
  dapAnVi: string;
  dapAnEn: string;
}

/** Trường của đề bài: app tìm mặc định trong các trường này, không lộ đáp án. */
export const FIELDS_DE_BAI = ['tieuDeVi', 'tieuDeEn', 'deBaiVi', 'deBaiEn', 'tags'] as const;

/** Mọi trường: dùng khi bật "Tìm cả trong đáp án" (`&dapAn=1`). */
export const FIELDS_TAT_CA = [...FIELDS_DE_BAI, 'dapAnVi', 'dapAnEn'] as const;

/** Build và app PHẢI dùng chung cấu hình này, nếu không chỉ mục nạp lại sẽ tìm sai. */
export const SEARCH_OPTIONS: Options<SearchDoc> = {
  fields: [...FIELDS_TAT_CA],
  storeFields: ['id', 'mang'],
  processTerm: (term) => chuanHoaTuKhoa(term),
  searchOptions: { boost: { tieuDeVi: 2, tieuDeEn: 2 }, prefix: true, fuzzy: 0.2 },
};
