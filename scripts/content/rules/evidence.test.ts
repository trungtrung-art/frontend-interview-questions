import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from '../test-helpers';
import { evidenceRule, parseEvidence } from './evidence';

const NGUON = '  loai: nguon\n  url: https://web.dev/articles/inp';
const run = (md: string) => evidenceRule(parsed(md), ctx());
const messages = (md: string) => run(md).map((e) => e.message).join('\n');

describe('parseEvidence', () => {
  it('đọc danh sách bằng chứng', () => {
    expect(parseEvidence(parsed()).items).toEqual([{ id: 'e1', loai: 'nguon', url: 'https://web.dev/articles/inp' }]);
  });
});

describe('evidenceRule', () => {
  it('fixture hợp lệ không có lỗi', () => {
    expect(run(validMd())).toEqual([]);
  });

  it('tham chiếu tới bằng chứng không tồn tại, báo đúng dòng', () => {
    const errors = run(validMd().replace('là 480ms {e1}', 'là 480ms {e2}'));
    expect(errors).toEqual([
      { file: 'cau-hoi/hieu-nang/mau-01.md', line: 13, rule: 'bang-chung', message: '{e2} không có trong khối bang-chung' },
    ]);
  });

  it('bằng chứng không được dùng', () => {
    expect(messages(validMd().replace(NGUON, `${NGUON}\n- id: e9\n  loai: chua-kiem`))).toContain(
      'Bằng chứng e9 không được dùng ở đâu',
    );
  });

  it('nguồn phải là https', () => {
    expect(messages(validMd().replace('https://web.dev', 'http://web.dev'))).toContain('https://');
  });

  it('id trùng', () => {
    expect(messages(validMd().replace(NGUON, `${NGUON}\n- id: e1\n  loai: chua-kiem`))).toContain('bị trùng id');
  });

  it('chay có repro hợp lệ thì không lỗi', () => {
    expect(run(validMd().replace(NGUON, '  loai: chay\n  repro: repro/mau-01/'))).toEqual([]);
  });

  it('chay trỏ tới repro không tồn tại', () => {
    expect(messages(validMd().replace(NGUON, '  loai: chay\n  repro: repro/khong-co/'))).toContain(
      'không tìm thấy repro/khong-co/README.md',
    );
  });

  it('README của repro thiếu mục', () => {
    expect(messages(validMd().replace(NGUON, '  loai: chay\n  repro: repro/thieu-muc/'))).toContain(
      'thiếu mục ## Kết quả kỳ vọng',
    );
  });

  it('README chỉ nhắc tên mục trong văn xuôi thì vẫn thiếu cả ba mục', () => {
    const text = messages(validMd().replace(NGUON, '  loai: chay\n  repro: repro/chi-nhac-ten/'));
    for (const s of ['Mục đích', 'Lệnh chạy', 'Kết quả kỳ vọng']) expect(text).toContain('thiếu mục ## ' + s);
  });

  it('repro phải có dạng repro/<id>/', () => {
    expect(messages(validMd().replace(NGUON, '  loai: chay\n  repro: ../ngoai/'))).toContain('repro/<id>/');
  });

  it('thiếu khối bang-chung', () => {
    expect(messages(validMd().replace(/:::bang-chung[\s\S]*$/, ''))).toContain('Thiếu khối :::bang-chung');
  });
});
