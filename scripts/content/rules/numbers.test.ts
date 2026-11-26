import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from '../test-helpers';
import { numbersRule } from './numbers';

const run = (md: string) => numbersRule(parsed(md), ctx());
const withProse = (s: string) => validMd().replace('Đo trước.', s);

describe('numbersRule', () => {
  it('fixture hợp lệ không có lỗi', () => {
    expect(run(validMd())).toEqual([]);
  });

  it('con số không có bằng chứng, báo đúng dòng', () => {
    expect(run(validMd().replace('là 480ms {e1}.', 'là 480ms.'))).toEqual([
      {
        file: 'cau-hoi/hieu-nang/mau-01.md',
        line: 13,
        rule: 'so-lieu',
        message: 'Con số "480ms" cần nhãn bằng chứng {eN} trong cùng câu (đặt trước dấu chấm)',
      },
    ]);
  });

  it('bỏ qua tiêu đề', () => {
    expect(run(validMd().replace('# Tiêu đề mẫu', '# Tiêu đề 480ms'))).toEqual([]);
  });

  it('bỏ qua code', () => {
    expect(run(withProse('Đo trước với `timeout 300ms`.'))).toEqual([]);
  });

  it('không nhầm chữ "s" đầu từ tiếng Việt là đơn vị giây', () => {
    expect(run(withProse('Có 5 sản phẩm.'))).toEqual([]);
  });

  it('bắt số thập phân và phần trăm', () => {
    expect(run(withProse('Giảm 1.5s và 30%.')).map((e) => e.message)).toEqual([
      'Con số "1.5s" cần nhãn bằng chứng {eN} trong cùng câu (đặt trước dấu chấm)',
      'Con số "30%" cần nhãn bằng chứng {eN} trong cùng câu (đặt trước dấu chấm)',
    ]);
  });

  it('bằng chứng ở câu sau không tính', () => {
    expect(run(withProse('Tốn 200ms. Xem {e1}.'))).toHaveLength(1);
  });

  it('bằng chứng ở dòng sau không tính', () => {
    expect(run(withProse('Tốn 200ms\n{e1}.'))).toHaveLength(1);
  });

  it.each(['Mất 3 giây.', 'It takes 200 milliseconds.', 'Giảm 30 phần trăm.', 'Bundle 50kB.', '60 FPS.'])(
    'bắt đơn vị viết chữ: %s',
    (s) => {
      expect(run(withProse(s))).toHaveLength(1);
    },
  );

  it('không nhầm "sao" là đơn vị', () => {
    expect(run(withProse('Có 2 sao.'))).toEqual([]);
  });
});

describe('numbersRule: dòng bắt đầu bằng #', () => {
  it('#1 không phải heading nên vẫn bị kiểm tra', () => {
    expect(run(withProse('#1 nguyên nhân là 300ms.'))).toHaveLength(1);
  });
});
