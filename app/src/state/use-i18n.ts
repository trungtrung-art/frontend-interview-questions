import { useCallback, useMemo } from 'react';
import { t, type TKey } from '../lib/i18n';
import type { Lang } from '../lib/types';
import { useProgress } from './progress';

export type Translate = (key: TKey, vars?: Record<string, string | number>) => string;

/** Ngôn ngữ giao diện và ngôn ngữ nội dung là một: theo cài đặt `ngonNgu`. */
export function useI18n(): { lang: Lang; tr: Translate } {
  const lang = useProgress().caiDat.ngonNgu;
  const tr = useCallback<Translate>((key, vars) => t(lang, key, vars), [lang]);
  return useMemo(() => ({ lang, tr }), [lang, tr]);
}
