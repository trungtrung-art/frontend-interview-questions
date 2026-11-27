import { buildContent, formatError } from '../content/build';

export interface LinkUse {
  /** Đường dẫn file câu hỏi, tương đối so với content/. */
  file: string;
  /** id bằng chứng, vd. e2. */
  ev: string;
}
export interface LinkRef {
  url: string;
  uses: LinkUse[];
}
export interface LinkResult {
  url: string;
  ok: boolean;
  status?: number;
  error?: string;
}

/** Mọi `url` trong khối bang-chung của content/, gộp theo url, sắp theo url. Nội dung sai → ném lỗi. */
export function collectLinks(contentDir: string): LinkRef[] {
  const r = buildContent(contentDir);
  if (!r.ok) {
    throw new Error(`Nội dung không hợp lệ (chạy npm run content để xem):\n${r.errors.map(formatError).join('\n')}`);
  }
  const map = new Map<string, LinkUse[]>();
  for (const q of r.bundle!.questions) {
    for (const ev of q.bangChung) {
      if (!ev.url) continue;
      map.set(ev.url, [...(map.get(ev.url) ?? []), { file: `cau-hoi/${q.mang}/${q.id}.md`, ev: ev.id }]);
    }
  }
  return [...map].map(([url, uses]) => ({ url, uses })).sort((a, b) => a.url.localeCompare(b.url));
}

const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; on-tap-link-check/1.0)', accept: 'text/html,*/*' };

async function status(url: string, method: 'HEAD' | 'GET', fetchImpl: typeof fetch, timeoutMs: number): Promise<number> {
  const res = await fetchImpl(url, { method, redirect: 'follow', headers: HEADERS, signal: AbortSignal.timeout(timeoutMs) });
  await res.body?.cancel();
  return res.status;
}

/** HEAD trước; HEAD lỗi hoặc trả mã ≥ 400 (nhiều trang chặn HEAD) thì thử lại bằng GET. Mã < 400 sau redirect là sống. */
export async function checkUrl(url: string, fetchImpl: typeof fetch = fetch, timeoutMs = 15_000): Promise<LinkResult> {
  try {
    const s = await status(url, 'HEAD', fetchImpl, timeoutMs);
    if (s < 400) return { url, ok: true, status: s };
  } catch {
    // thử GET bên dưới
  }
  try {
    const s = await status(url, 'GET', fetchImpl, timeoutMs);
    return { url, ok: s < 400, status: s };
  } catch (e) {
    return { url, ok: false, error: (e as Error).message };
  }
}

/** Kiểm tra song song tối đa `concurrency` link; kết quả giữ đúng thứ tự đầu vào. */
export async function checkAll(links: LinkRef[], fetchImpl: typeof fetch = fetch, concurrency = 4): Promise<LinkResult[]> {
  const results: LinkResult[] = new Array(links.length);
  let next = 0;
  const worker = async () => {
    while (next < links.length) {
      const i = next++;
      results[i] = await checkUrl(links[i].url, fetchImpl);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, links.length) }, worker));
  return results;
}

export interface LinkReport {
  broken: number;
  /** In ra console. */
  text: string;
  /** Ghi vào $GITHUB_STEP_SUMMARY. */
  markdown: string;
  /** Dòng `::warning` để GitHub Actions hiện cảnh báo gắn với file. */
  annotations: string[];
}

export function formatReport(links: LinkRef[], results: LinkResult[]): LinkReport {
  const why = (r: LinkResult) => (r.status !== undefined ? `HTTP ${r.status}` : (r.error ?? 'lỗi không rõ'));
  const where = (l: LinkRef) => l.uses.map((u) => `${u.file} ${u.ev}`).join(', ');
  const bad = links.flatMap((l, i) => (results[i].ok ? [] : [{ link: l, result: results[i] }]));
  if (bad.length === 0) {
    return {
      broken: 0,
      text: `✓ ${links.length} link đều mở được`,
      markdown: `## Kiểm tra link\n\n✓ ${links.length} link đều mở được.\n`,
      annotations: [],
    };
  }
  const text = [
    `⚠ ${bad.length}/${links.length} link không mở được:`,
    ...bad.map((b) => `  ${b.link.url} (${why(b.result)}) ← ${where(b.link)}`),
  ].join('\n');
  const rows = bad.map((b) => `| ${b.link.url} | ${why(b.result)} | ${where(b.link)} |`).join('\n');
  const markdown = `## Kiểm tra link\n\n⚠ ${bad.length}/${links.length} link không mở được:\n\n| Link | Lý do | Dùng ở |\n|---|---|---|\n${rows}\n`;
  const annotations = bad.flatMap((b) =>
    b.link.uses.map((u) => `::warning file=content/${u.file}::Bằng chứng ${u.ev}: link không mở được (${why(b.result)}) ${b.link.url}`),
  );
  return { broken: bad.length, text, markdown, annotations };
}
