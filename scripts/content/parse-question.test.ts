import { describe, expect, it } from 'vitest';
import { parseQuestion } from './parse-question';
import { VALID_FILE, validMd } from './test-helpers';

describe('parseQuestion', () => {
  it('đọc frontmatter và ba khối, ghi đúng dòng bắt đầu', () => {
    const { question, errors } = parseQuestion(VALID_FILE, validMd());
    expect(errors).toEqual([]);
    expect(question.frontmatter.id).toBe('mau-01');
    expect(question.frontmatter['cap-nhat']).toBe('2026-11-26');
    expect(question.blocks.vi?.startLine).toBe(11);
    expect(question.blocks.vi?.content.split('\n')[0]).toBe('# Tiêu đề mẫu');
    expect(question.blocks.en?.content).toContain('# Sample title');
    expect(question.blocks['bang-chung']?.content).toContain('id: e1');
  });

  it('đổi CRLF thành LF', () => {
    const { question, errors } = parseQuestion(VALID_FILE, validMd().replace(/\n/g, '\r\n'));
    expect(errors).toEqual([]);
    expect(question.raw).not.toContain('\r');
  });

  it('báo lỗi khi thiếu frontmatter', () => {
    const { errors } = parseQuestion(VALID_FILE, ':::vi\n# A\n:::\n');
    expect(errors[0]).toMatchObject({ rule: 'cu-phap', line: 1 });
  });

  it('báo lỗi khi khối không được đóng', () => {
    const md = validMd().replace(/\n:::\n\n:::bang-chung[\s\S]*$/, '\n');
    const { errors } = parseQuestion(VALID_FILE, md);
    expect(errors.some((e) => e.message.includes('không được đóng'))).toBe(true);
  });

  it('báo lỗi khi có chữ nằm ngoài khối', () => {
    const md = validMd().replace(':::en', 'chữ lạc\n:::en');
    const { errors } = parseQuestion(VALID_FILE, md);
    expect(errors.some((e) => e.message.includes('ngoài khối'))).toBe(true);
  });

  it('dòng ::: bên trong fenced code không đóng khối', () => {
    const md = validMd().replace('Đo trước.', 'Đo trước.\n```txt\n:::\n```');
    const { question, errors } = parseQuestion(VALID_FILE, md);
    expect(errors).toEqual([]);
    expect(question.blocks.vi?.content).toContain('## Trả lời mẫu 60 giây');
  });

  it('bỏ BOM UTF-8 ở đầu file', () => {
    const { question, errors } = parseQuestion(VALID_FILE, '\uFEFF' + validMd());
    expect(errors).toEqual([]);
    expect(question.frontmatter.id).toBe('mau-01');
    expect(question.raw.startsWith('\uFEFF')).toBe(false);
  });

  it('chấp nhận --- có khoảng trắng cuối dòng', () => {
    const md = validMd().replace('\n---\n\n:::vi', '\n--- \n\n:::vi');
    const { question, errors } = parseQuestion(VALID_FILE, md);
    expect(errors).toEqual([]);
    expect(question.frontmatter.id).toBe('mau-01');
  });
});

describe('parseQuestion: bổ sung', () => {
  it('quên đóng khối :::en thì báo khối bị bỏ quên và vẫn mở khối kế tiếp', () => {
    const md = validMd().replace(/:::\n(\n*:::bang-chung)/, '$1');
    const { question, errors } = parseQuestion(VALID_FILE, md);
    expect(errors.map((e) => e.message)).toContainEqual(
      expect.stringMatching(/^Khối :::en \(mở ở dòng \d+\) chưa đóng bằng ::: trước khi mở :::bang-chung$/),
    );
    expect(errors.every((e) => e.rule === 'cu-phap')).toBe(true);
    expect(question.blocks['bang-chung']).toBeDefined();
  });

  it('fence ~~~ chứa ::: không làm đóng khối', () => {
    const md = validMd().replace('Đo trước.', 'Đo trước.\n~~~text\n:::\n~~~');
    expect(parseQuestion(VALID_FILE, md).errors).toEqual([]);
  });

  it('văn bản NFD được chuẩn hoá về NFC', () => {
    const nfd = parseQuestion(VALID_FILE, validMd().normalize('NFD'));
    expect(nfd.errors).toEqual([]);
    expect(nfd.question.blocks.vi?.content).toBe(parseQuestion(VALID_FILE, validMd()).question.blocks.vi?.content);
  });
});
