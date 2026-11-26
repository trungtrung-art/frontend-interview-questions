import areas from '@data/areas.json';
import glossary from '@data/glossary.json';
import questions from '@data/questions.json';
import searchIndex from '@data/search-index.json?raw';
import type { AreaOut, GlossaryOut, QuestionOut } from '../../../shared/content-types';
import { makeContent } from './make-content';

/** Dữ liệu được nhúng lúc build: bản Pages và bản file:// đều không cần fetch. */
export const bundledContent = makeContent({
  areas: areas as AreaOut[],
  questions: questions as QuestionOut[],
  glossary: glossary as GlossaryOut[],
  searchIndex: searchIndex as string,
});
