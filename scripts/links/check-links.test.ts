import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { checkAll, checkUrl, collectLinks, formatReport, type LinkRef } from './check-links';

const FIXTURE = fileURLToPath(new URL('../../app/e2e/fixtures/content/', import.meta.url));

/** fetch giả: trả mã theo `${method} ${url}`; giá trị Error thì ném lỗi mạng. */
function fakeFetch(table: Record<string, number | Error>) {
  const f = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(url)}`;
    const v = table[key];
    if (v === undefined) throw new Error(`fetch giả chưa có ${key}`);
    if (v instanceof Error) throw v;
    return new Response(init?.method === 'HEAD' ? null : 'body', { status: v });
  });
  return { f, impl: f as unknown as typeof fetch };
}

describe('collectLinks', () => {
  it('lấy mọi url của bằng chứng, kèm file và id bằng chứng, sắp theo url', () => {
    expect(collectLinks(FIXTURE)).toEqual([
      {
        url: 'https://developer.mozilla.org/en-US/docs/Web/API/AbortController',
        uses: [{ file: 'cau-hoi/ai-features/fx-02.md', ev: 'e1' }],
      },
      { url: 'https://kafka.apache.org/documentation/', uses: [{ file: 'cau-hoi/backend/fx-03.md', ev: expect.stringMatching(/^e\d+$/) }] },
      { url: 'https://web.dev/articles/inp', uses: [{ file: 'cau-hoi/hieu-nang/fx-01.md', ev: expect.stringMatching(/^e\d+$/) }] },
    ]);
  });
});

describe('checkUrl', () => {
  const U = 'https://example.com/a';

  it('HEAD 200 → sống, không gọi GET', async () => {
    const { f, impl } = fakeFetch({ [`HEAD ${U}`]: 200 });
    expect(await checkUrl(U, impl)).toEqual({ url: U, ok: true, status: 200 });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('HEAD bị chặn (405) → thử GET, GET 200 → sống', async () => {
    const { f, impl } = fakeFetch({ [`HEAD ${U}`]: 405, [`GET ${U}`]: 200 });
    expect(await checkUrl(U, impl)).toEqual({ url: U, ok: true, status: 200 });
    expect(f.mock.calls.map((c) => c[1]?.method)).toEqual(['HEAD', 'GET']);
  });

  it('HEAD và GET đều 404 → hỏng, giữ mã HTTP', async () => {
    const { impl } = fakeFetch({ [`HEAD ${U}`]: 404, [`GET ${U}`]: 404 });
    expect(await checkUrl(U, impl)).toEqual({ url: U, ok: false, status: 404 });
  });

  it('lỗi mạng ở cả hai lần → hỏng, giữ thông báo lỗi', async () => {
    const { impl } = fakeFetch({ [`HEAD ${U}`]: new Error('ENOTFOUND'), [`GET ${U}`]: new Error('ENOTFOUND') });
    expect(await checkUrl(U, impl)).toEqual({ url: U, ok: false, error: 'ENOTFOUND' });
  });
});

describe('checkAll + formatReport', () => {
  it('giữ thứ tự, đếm link hỏng, sinh cảnh báo gắn với từng file dùng link', async () => {
    const links: LinkRef[] = [
      { url: 'https://a.test/', uses: [{ file: 'cau-hoi/x/q-1.md', ev: 'e1' }] },
      {
        url: 'https://b.test/',
        uses: [
          { file: 'cau-hoi/x/q-1.md', ev: 'e2' },
          { file: 'cau-hoi/y/q-2.md', ev: 'e3' },
        ],
      },
    ];
    const { impl } = fakeFetch({ 'HEAD https://a.test/': 200, 'HEAD https://b.test/': 404, 'GET https://b.test/': 410 });
    const results = await checkAll(links, impl);
    expect(results.map((r) => r.ok)).toEqual([true, false]);

    const rep = formatReport(links, results);
    expect(rep.broken).toBe(1);
    expect(rep.text).toContain('https://b.test/ (HTTP 410)');
    expect(rep.markdown).toContain('| https://b.test/ | HTTP 410 |');
    expect(rep.annotations).toEqual([
      '::warning file=content/cau-hoi/x/q-1.md::Bằng chứng e2: link không mở được (HTTP 410) https://b.test/',
      '::warning file=content/cau-hoi/y/q-2.md::Bằng chứng e3: link không mở được (HTTP 410) https://b.test/',
    ]);
  });

  it('không có link hỏng → báo tất cả đều mở được, không có cảnh báo', () => {
    const rep = formatReport([{ url: 'https://a.test/', uses: [] }], [{ url: 'https://a.test/', ok: true, status: 200 }]);
    expect(rep).toMatchObject({ broken: 0, text: '✓ 1 link đều mở được', annotations: [] });
  });
});
