import { useLayoutEffect, useRef } from 'react';
import type { EvidenceOut } from '../../../shared/content-types';
import { attachEvidence } from '../render/evidence';
import { renderMermaid } from '../render/mermaid';
import { attachTerms } from '../render/terms';
import { useContent } from '../state/content';
import { useI18n } from '../state/use-i18n';

/**
 * HTML do pipeline sinh ra. Nội dung đã qua kiểm tra (cấm thẻ HTML trong văn xuôi), nên được coi là
 * tin cậy. Sau khi mount: gắn tooltip thuật ngữ, popover bằng chứng, vẽ sơ đồ.
 */
export function RichHtml({ html, evidence }: { html: string; evidence: readonly EvidenceOut[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const { termByName } = useContent();
  const { lang, tr } = useI18n();

  // Layout effect: gắn tooltip/popover ngay trong commit, trước khi ai đó tương tác.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const offTerms = attachTerms(el, termByName, lang);
    const offEvidence = attachEvidence(el, evidence, lang, { repro: tr('ev.repro'), nguon: tr('ev.nguon') });
    void renderMermaid(el, { errorLabel: tr('soDo.loi') });
    return () => {
      offTerms();
      offEvidence();
    };
  }, [html, evidence, lang, termByName, tr]);

  return <div ref={ref} className="prose" dangerouslySetInnerHTML={{ __html: html }} />;
}
