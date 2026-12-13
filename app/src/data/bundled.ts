/// <reference types="vite/client" />
import areas from '@data/areas.json';
import glossary from '@data/glossary.json';
import onTap from '@data/on-tap.json';
import questions from '@data/questions.json';
import searchIndex from '@data/search-index.json?raw';
import type { AreaOut, GlossaryOut, OnTapNoiDungOut, OnTapOut, QuestionOut } from '../../../shared/content-types';
import { makeContent } from './make-content';

// HTML trang ôn khá nặng (~140 KB/mảng): mỗi mảng một chunk, chỉ nạp khi mở trang đó.
const onTapFiles = import.meta.glob<OnTapNoiDungOut>('@data/on-tap/*.json', { import: 'default' });

async function taiOnTap(mang: string): Promise<string | undefined> {
  const key = Object.keys(onTapFiles).find((k) => k.endsWith(`/on-tap/${mang}.json`));
  return key ? (await onTapFiles[key]()).html : undefined;
}

/** Dữ liệu được nhúng lúc build: bản Pages và bản file:// đều không cần fetch. */
export const bundledContent = makeContent({
  areas: areas as AreaOut[],
  questions: questions as QuestionOut[],
  glossary: glossary as GlossaryOut[],
  searchIndex: searchIndex as string,
  onTap: onTap as OnTapOut[],
  taiOnTap,
});
