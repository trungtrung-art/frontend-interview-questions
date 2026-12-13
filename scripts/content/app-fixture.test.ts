import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildContent, formatError } from './build';

const DIR = fileURLToPath(new URL('../../app/e2e/fixtures/content/', import.meta.url));

describe('bộ nội dung fixture của app', () => {
  it('hợp lệ theo mọi quy tắc của kế hoạch A', () => {
    const r = buildContent(DIR, undefined, { onTapDir: `${DIR}on-tap` });
    expect(r.errors.map(formatError)).toEqual([]);
    expect(r.bundle!.questions.map((q) => q.id)).toEqual(['fx-01', 'fx-02', 'fx-03']);
    expect(r.bundle!.glossary.map((g) => g.term)).toEqual(['INP', 'SSE']);
    expect(r.bundle!.areas.map((a) => a.id)).toEqual(['hieu-nang', 'backend', 'ai-features']);
    expect(r.bundle!.onTap.map((t) => t.mang)).toEqual(['hieu-nang', 'backend']);
  });
});
