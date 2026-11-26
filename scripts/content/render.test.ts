import { describe, expect, it } from 'vitest';
import { renderBlock } from './render';
import { parseEvidence } from './rules/evidence';
import { SECTION_KEYS } from './sections';
import { parsed } from './test-helpers';

const q = parsed();
const ev = parseEvidence(q).items;

describe('renderBlock', () => {
  const vi = renderBlock(q.blocks.vi!.content, 'vi', ev);

  it('lấy tiêu đề và tách đủ 8 mục đúng thứ tự', () => {
    expect(vi.tieuDe).toBe('Tiêu đề mẫu');
    expect(vi.sections.map((s) => s.key)).toEqual([...SECTION_KEYS]);
    expect(vi.sections[0].tieuDe).toBe('Tình huống');
  });

  it('tiêu đề render inline, inline code thành <code>', () => {
    const r = renderBlock('# Vì sao `useMemo` chậm\n## Tình huống\nx\n', 'vi', []);
    expect(r.tieuDe).toBe('Vì sao <code>useMemo</code> chậm');
  });

  it('đổi thuật ngữ thành abbr', () => {
    expect(vi.sections[0].html).toContain('<abbr class="term" data-term="INP">INP</abbr>');
  });

  it('đổi {e1} thành nút bằng chứng có nhãn theo ngôn ngữ', () => {
    expect(vi.sections[0].html).toContain(
      '<button type="button" class="ev" data-ev="e1" data-loai="nguon" aria-label="có nguồn (e1)">📖</button>',
    );
    const en = renderBlock(q.blocks.en!.content, 'en', ev);
    expect(en.sections[0].html).toContain('aria-label="sourced (e1)"');
  });

  it('khối mermaid thành pre.mermaid đã escape', () => {
    expect(vi.sections[2].html).toContain('<pre class="mermaid">flowchart LR\n  A --&gt; B</pre>');
  });

  it('không đụng vào code; {eN} không có thật thì để nguyên', () => {
    const r = renderBlock('# T\n## Tình huống\nDùng `[[X]]` và {e7}.\n', 'vi', []);
    expect(r.sections[0].html).toContain('<code>[[X]]</code>');
    expect(r.sections[0].html).toContain('{e7}');
  });
});
