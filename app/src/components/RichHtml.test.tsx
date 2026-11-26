import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { EvidenceOut } from '../../../shared/content-types';
import { renderWithApp } from '../test/render';
import { RichHtml } from './RichHtml';

const HTML =
  '<p>Chỉ số <abbr class="term" data-term="INP">INP</abbr> cao ' +
  '<button type="button" class="ev" data-ev="e2" data-loai="nguon" aria-label="có nguồn (e2)">📖</button>.</p>' +
  '<pre class="mermaid">flowchart LR\n  A --&gt; B</pre>';
const EV: EvidenceOut[] = [{ id: 'e2', loai: 'nguon', url: 'https://web.dev/articles/inp' }];

describe('RichHtml', () => {
  it('chèn HTML, gắn tooltip (từ glossary), popover bằng chứng và vẽ sơ đồ', async () => {
    renderWithApp(<RichHtml html={HTML} evidence={EV} />);
    const abbr = await screen.findByText('INP');
    await waitFor(() => expect(abbr).toHaveAttribute('aria-describedby'));
    fireEvent.focus(abbr);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Interaction to Next Paint');

    fireEvent.click(screen.getByRole('button', { name: 'có nguồn (e2)' }));
    expect(screen.getByRole('note')).toHaveTextContent('📖 có nguồn (e2)');

    expect(await screen.findByTestId('mermaid-svg')).toBeInTheDocument();
  });
});
