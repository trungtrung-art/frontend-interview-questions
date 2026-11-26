import { describe, expect, it } from 'vitest';
import { countMermaid, findHeadings } from './sections';

describe('findHeadings', () => {
  it('giữ nguyên inline code trong text heading', () => {
    expect(findHeadings('# Vì sao `useMemo` chậm').map((h) => h.text)).toEqual(['Vì sao `useMemo` chậm']);
  });

  it('bỏ qua heading trong fenced code', () => {
    expect(findHeadings('```md\n## Giả\n```\n## Thật').map((h) => h.text)).toEqual(['Thật']);
  });
});

describe('countMermaid', () => {
  it('đếm fence ```mermaid', () => {
    expect(countMermaid('```mermaid\nA-->B\n```')).toBe(1);
  });

  it('đếm fence ~~~mermaid', () => {
    expect(countMermaid('~~~mermaid\nA-->B\n~~~')).toBe(1);
  });

  it('không đếm ví dụ mermaid nằm trong fence ngoài', () => {
    expect(countMermaid('````md\n```mermaid\nA-->B\n```\n````')).toBe(0);
  });
});
