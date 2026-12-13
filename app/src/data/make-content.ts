import {
  idTimOnTap,
  type AreaOut,
  type GlossaryOut,
  type MucOnTap,
  type OnTapOut,
  type QuestionOut,
} from '../../../shared/content-types';
import { createSearch, type SearchFn } from '../lib/search';

/** Các file JSON trong generated/data (và ContentBundle của kế hoạch A). */
export interface RawContent {
  areas: AreaOut[];
  questions: QuestionOut[];
  glossary: GlossaryOut[];
  /** Nội dung search-index.json (chuỗi JSON). */
  searchIndex: string;
  /** on-tap.json. */
  onTap?: OnTapOut[];
  /** HTML trang ôn theo mảng, khi đã có sẵn (test). */
  onTapHtml?: Record<string, string>;
  /** Nạp HTML trang ôn của một mảng (bản build: nạp lười từng file). Ưu tiên hơn onTapHtml. */
  taiOnTap?: (mang: string) => Promise<string | undefined>;
}

/** Một mục trang ôn kèm mục ## chứa nó (nếu là ###). */
export interface MucOnTapDayDu {
  mang: string;
  muc: MucOnTap;
  cha?: MucOnTap;
}

export interface ContentData {
  areas: AreaOut[];
  questions: QuestionOut[];
  glossary: GlossaryOut[];
  areaById: Map<string, AreaOut>;
  questionById: Map<string, QuestionOut>;
  termByName: Map<string, GlossaryOut>;
  search: SearchFn;
  onTap: OnTapOut[];
  onTapByMang: Map<string, OnTapOut>;
  /** Tra mục trang ôn theo id trong chỉ mục tìm kiếm (idTimOnTap). */
  mucOnTapByIdTim: Map<string, MucOnTapDayDu>;
  /** Cùng một mảng luôn trả cùng một promise (dùng được với use()). */
  taiOnTap: (mang: string) => Promise<string | undefined>;
}

function mucTheoIdTim(onTap: OnTapOut[]): Map<string, MucOnTapDayDu> {
  const out = new Map<string, MucOnTapDayDu>();
  for (const t of onTap) {
    let cha: MucOnTap | undefined;
    for (const muc of t.mucLuc) {
      if (muc.cap === 2) cha = muc;
      out.set(idTimOnTap(t.mang, muc.id), { mang: t.mang, muc, ...(muc.cap === 3 && cha && { cha }) });
    }
  }
  return out;
}

export function makeContent(raw: RawContent): ContentData {
  const onTap = raw.onTap ?? [];
  const tai = raw.taiOnTap ?? ((mang: string) => Promise.resolve(raw.onTapHtml?.[mang]));
  const daTai = new Map<string, Promise<string | undefined>>();
  return {
    areas: raw.areas,
    questions: raw.questions,
    glossary: raw.glossary,
    areaById: new Map(raw.areas.map((a) => [a.id, a])),
    questionById: new Map(raw.questions.map((q) => [q.id, q])),
    termByName: new Map(raw.glossary.map((g) => [g.term, g])),
    search: createSearch(raw.searchIndex),
    onTap,
    onTapByMang: new Map(onTap.map((t) => [t.mang, t])),
    mucOnTapByIdTim: mucTheoIdTim(onTap),
    taiOnTap: (mang) => {
      let p = daTai.get(mang);
      if (!p) {
        p = tai(mang);
        daTai.set(mang, p);
        // Lỗi nạp (mạng chập chờn) không bị nhớ mãi: lần sau thử lại.
        p.catch(() => daTai.delete(mang));
      }
      return p;
    },
  };
}
