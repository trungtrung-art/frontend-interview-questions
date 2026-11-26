import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from '../test-helpers';
import { sectionsRule } from './sections';

const run = (md: string) => sectionsRule(parsed(md), ctx());

describe('sectionsRule', () => {
  it('fixture hợp lệ không có lỗi', () => {
    expect(run(validMd())).toEqual([]);
  });

  it('cấm {eN} hoặc [[thuật ngữ]] trong tiêu đề', () => {
    const errors = run(validMd().replace('# Tiêu đề mẫu', '# Tiêu đề [[INP]] mẫu'));
    expect(errors.map((e) => e.message)).toContain('Tiêu đề "Tiêu đề [[INP]] mẫu" không được chứa {eN} hoặc [[thuật ngữ]]');
    expect(errors[0]).toMatchObject({ rule: 'muc' });
  });

  it('thiếu một mục ở khối vi', () => {
    const errors = run(validMd().replace('## Đánh đổi\nTốn công.\n', ''));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ rule: 'muc', line: 11 });
    expect(errors[0].message).toContain('Khối vi');
  });

  it('khối en không có sơ đồ thì báo cả thiếu sơ đồ lẫn lệch số sơ đồ', () => {
    const errors = run(validMd().replace('## Diagram\n```mermaid\nflowchart LR\n  A --> B\n```\n', '## Diagram\nNone.\n'));
    const text = errors.map((e) => e.message).join('\n');
    expect(text).toContain('Khối en chưa có sơ đồ');
    expect(text).toContain('vi có 1, en có 0');
  });

  it('thiếu hẳn khối en', () => {
    const errors = run(validMd().replace(/:::en\n[\s\S]*?\n:::\n/, ''));
    expect(errors.map((e) => e.message)).toContain('Thiếu khối :::en');
  });

  it('bỏ qua heading nằm trong fenced code', () => {
    expect(run(validMd().replace('Đo trước.', 'Đo trước.\n```md\n## Giả\n```'))).toEqual([]);
  });

  it('phải có đúng một tiêu đề #', () => {
    const errors = run(validMd().replace('# Tiêu đề mẫu\n', ''));
    expect(errors[0].message).toContain('đúng một tiêu đề #');
  });
});

describe('sectionsRule: nội dung trước mục đầu', () => {
  it('báo đoạn nằm giữa # và ## đầu tiên', () => {
    const errors = run(validMd().replace('# Tiêu đề mẫu\n', '# Tiêu đề mẫu\nĐoạn mở đầu.\n'));
    expect(errors).toEqual([
      {
        file: 'cau-hoi/hieu-nang/mau-01.md',
        line: 12,
        rule: 'muc',
        message: 'Khối vi có nội dung trước mục ## đầu tiên — nội dung này sẽ bị bỏ khi render',
      },
    ]);
  });
});
