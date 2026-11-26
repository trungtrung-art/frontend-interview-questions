import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderMermaid, type MermaidApi } from './mermaid';

function fake(render: MermaidApi['render']) {
  const api = { initialize: vi.fn(), render: vi.fn(render) };
  return { api, load: vi.fn(async () => api) };
}

function mount(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

const okSvg: MermaidApi['render'] = async (id) => ({ svg: `<svg id="${id}"></svg>` });

afterEach(() => {
  document.body.innerHTML = '';
});

describe('renderMermaid', () => {
  it('thay pre.mermaid bằng SVG, truyền mã nguồn đã bỏ escape', async () => {
    const root = mount('<pre class="mermaid">flowchart LR\n  A --&gt; B</pre>');
    const { api, load } = fake(okSvg);
    await renderMermaid(root, { errorLabel: 'Lỗi', load });
    expect(root.querySelector('pre.mermaid')).toBeNull();
    expect(root.querySelector('.mermaid-svg svg')).not.toBeNull();
    expect(api.render).toHaveBeenCalledWith(expect.stringMatching(/^mmd-\d+$/), 'flowchart LR\n  A --> B');
    expect(api.initialize).toHaveBeenCalledWith({ startOnLoad: false, securityLevel: 'strict', theme: 'default' });
  });

  it('lỗi cú pháp: hiện thông báo và mã nguồn, phần còn lại của trang không bị ảnh hưởng', async () => {
    const root = mount('<pre class="mermaid">flowchart ???</pre><p>còn lại</p>');
    const { load } = fake(async () => {
      throw new Error('Parse error on line 1');
    });
    await renderMermaid(root, { errorLabel: 'Không vẽ được sơ đồ', load });
    const box = root.querySelector('.mermaid-error')!;
    expect(box).toHaveAttribute('role', 'alert');
    expect(box).toHaveTextContent('Không vẽ được sơ đồ: Parse error on line 1');
    expect(box.querySelector('pre')).toHaveTextContent('flowchart ???');
    expect(root).toHaveTextContent('còn lại');
  });

  it('không có sơ đồ thì không tải mermaid', async () => {
    const root = mount('<p>không có sơ đồ</p>');
    const { load } = fake(okSvg);
    await renderMermaid(root, { errorLabel: 'Lỗi', load });
    expect(load).not.toHaveBeenCalled();
  });

  it('gọi hai lần liền nhau (StrictMode) không vẽ trùng', async () => {
    const root = mount('<pre class="mermaid">a</pre><pre class="mermaid">b</pre>');
    const { api, load } = fake(okSvg);
    await Promise.all([
      renderMermaid(root, { errorLabel: 'Lỗi', load }),
      renderMermaid(root, { errorLabel: 'Lỗi', load }),
    ]);
    expect(api.render).toHaveBeenCalledTimes(2);
    expect(root.querySelectorAll('.mermaid-svg')).toHaveLength(2);
  });

  it('giao diện tối thì dùng theme dark', async () => {
    document.documentElement.dataset.theme = 'toi';
    const root = mount('<pre class="mermaid">a</pre>');
    const { api, load } = fake(okSvg);
    await renderMermaid(root, { errorLabel: 'Lỗi', load });
    expect(api.initialize).toHaveBeenCalledWith(expect.objectContaining({ theme: 'dark' }));
  });

  it('tải mermaid thất bại thì mọi khối hiện mã nguồn', async () => {
    const root = mount('<pre class="mermaid">a</pre><pre class="mermaid">b</pre>');
    const load = vi.fn(async (): Promise<MermaidApi> => {
      throw new Error('mất mạng');
    });
    await renderMermaid(root, { errorLabel: 'Lỗi', load });
    expect(root.querySelectorAll('.mermaid-error')).toHaveLength(2);
  });
});
