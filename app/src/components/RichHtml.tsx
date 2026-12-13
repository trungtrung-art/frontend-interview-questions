import { useLayoutEffect, useRef } from 'react';
import type { EvidenceOut } from '../../../shared/content-types';
import { useCheDoToi } from '../lib/use-che-do-toi';
import { attachEvidence } from '../render/evidence';
import { khoiPhucMermaid, renderMermaid } from '../render/mermaid';
import { MAU_SO_DO } from '../render/mermaid-theme';
import { attachTerms } from '../render/terms';
import { useContent } from '../state/content';
import { useI18n } from '../state/use-i18n';
import { cn } from '../ui/cn';

/**
 * HTML do pipeline sinh ra. Nội dung đã qua kiểm tra (cấm thẻ HTML trong văn xuôi), nên được coi là
 * tin cậy. Sau khi mount: gắn tooltip thuật ngữ, popover bằng chứng, vẽ sơ đồ theo màu của chế độ hiện tại.
 */
export function RichHtml({
  html,
  evidence,
  className,
}: {
  html: string;
  evidence: readonly EvidenceOut[];
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { termByName } = useContent();
  const { lang, tr } = useI18n();
  const toi = useCheDoToi();

  // Layout effect: gắn tooltip/popover ngay trong commit, trước khi ai đó tương tác.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const offTerms = attachTerms(el, termByName, lang);
    const offEvidence = attachEvidence(el, evidence, lang, { repro: tr('ev.repro'), nguon: tr('ev.nguon') });
    // Đổi sáng/tối: sơ đồ đã vẽ bằng màu cũ được đưa về mã nguồn rồi vẽ lại.
    khoiPhucMermaid(el, toi);
    void renderMermaid(el, { errorLabel: tr('soDo.loi'), mau: toi ? MAU_SO_DO.toi : MAU_SO_DO.sang });
    return () => {
      offTerms();
      offEvidence();
    };
  }, [html, evidence, lang, termByName, tr, toi]);

  return <div ref={ref} className={cn('prose', className)} dangerouslySetInnerHTML={{ __html: html }} />;
}
