/** Kiểu dữ liệu JSON mà pipeline sinh ra và web app đọc. */

export type Tang = 'sau' | 'vung' | 'khai-niem';
export type LoaiBangChung = 'chay' | 'nguon' | 'chua-kiem';
export type Nhom = 'loi-frontend' | 'ngoai-frontend' | 'ai-senior';
export type SectionKey =
  | 'tinh-huong'
  | 'cau-hoi'
  | 'so-do'
  | 'cach-xu-ly'
  | 'bay'
  | 'danh-doi'
  | 'dao-sau'
  | 'tra-loi-mau';

export interface RenderedSection {
  key: SectionKey;
  /** HTML inline (đã render), có thể chứa <code>. */
  tieuDe: string;
  html: string;
}

export interface RenderedLang {
  /** HTML inline (đã render), có thể chứa <code>. */
  tieuDe: string;
  sections: RenderedSection[];
}

export interface EvidenceOut {
  id: string;
  loai: LoaiBangChung;
  repro?: string;
  url?: string;
  ghiChu?: string;
}

export interface QuestionOut {
  id: string;
  mang: string;
  tang: Tang;
  tags: string[];
  lienQuan: string[];
  capNhat: string;
  /** 12 ký tự hex đầu của sha256 nội dung file — đổi khi câu được sửa. */
  maBam: string;
  vi: RenderedLang;
  en: RenderedLang;
  bangChung: EvidenceOut[];
}

export interface GlossaryOut {
  term: string;
  dayDu?: string;
  vi: string;
  en: string;
  phatAm: string;
  viDu?: string;
  /** id các câu hỏi có dùng thuật ngữ này. */
  cauHoi: string[];
}

export interface AreaOut {
  id: string;
  vi: string;
  en: string;
  nhom: Nhom;
  tang: Tang;
  thuTu: number;
}

/** Các mục được hiện trước khi bấm "Hiện đáp án" và được tìm mặc định. */
export const SECTIONS_DE_BAI: readonly SectionKey[] = ['tinh-huong', 'cau-hoi'];

export function laDeBai(key: SectionKey): boolean {
  return SECTIONS_DE_BAI.includes(key);
}

/** Một mục trong mục lục trang ôn (heading ## hoặc ###). */
export interface MucOnTap {
  cap: 2 | 3;
  /** id ổn định (ASCII) của heading, cũng là `?muc=` trên route. */
  id: string;
  /** HTML inline (đã render), có thể chứa <code>. */
  tieuDe: string;
}

/** Chỉ mục của một trang ôn `on-tap/<mang>.md` (on-tap.json). HTML nằm riêng ở on-tap/<mang>.json. */
export interface OnTapOut {
  mang: string;
  /** HTML inline của heading #, hoặc tên mảng nếu file không có #. */
  tieuDe: string;
  mucLuc: MucOnTap[];
}

/** Nội dung một trang ôn (on-tap/<mang>.json), nạp lười khi mở trang. */
export interface OnTapNoiDungOut {
  mang: string;
  html: string;
}

/** id của một mục trang ôn trong chỉ mục tìm kiếm; không trùng dạng id câu hỏi. */
export function idTimOnTap(mang: string, muc: string): string {
  return `on-tap/${mang}#${muc}`;
}

export function tachIdTimOnTap(id: string): { mang: string; muc: string } | undefined {
  const m = /^on-tap\/([^#]+)#(.+)$/.exec(id);
  return m ? { mang: m[1], muc: m[2] } : undefined;
}
