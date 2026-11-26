import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from '../test-helpers';
import { rawHtmlRule } from './raw-html';

const run = (md: string) => rawHtmlRule(parsed(md), ctx());
const withProse = (s: string) => validMd().replace('Đo trước.', s);

describe('rawHtmlRule', () => {
  it('fixture hợp lệ không có lỗi', () => {
    expect(run(validMd())).toEqual([]);
  });

  it('thẻ HTML trong văn xuôi bị báo đúng dòng', () => {
    const errors = run(withProse('Thay <input> bằng <textarea>.'));
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatchObject({ line: 22, rule: 'html-tho' });
    expect(errors[0].message).toContain('"<input"');
  });

  it('thẻ trong backtick thì hợp lệ', () => {
    expect(run(withProse('Thay `<input>` bằng `<textarea>`.'))).toEqual([]);
  });

  it('autolink không bị tính là thẻ', () => {
    expect(run(withProse('Xem <https://web.dev>.'))).toEqual([]);
  });
});
