import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCliArgs } from './cli-args';

const root = resolve('/repo');

describe('parseCliArgs', () => {
  it('mặc định: content/ và on-tap/ → generated/data/', () => {
    expect(parseCliArgs([], root)).toEqual({
      contentDir: resolve(root, 'content'),
      outDir: resolve(root, 'generated', 'data'),
      onTapDir: resolve(root, 'on-tap'),
    });
  });

  it('đọc --content, --out và --on-tap, tương đối so với root', () => {
    expect(
      parseCliArgs(
        ['--content', 'app/e2e/fixtures/content', '--out', 'generated/fixture-data', '--on-tap', 'x/on-tap'],
        root,
      ),
    ).toEqual({
      contentDir: resolve(root, 'app/e2e/fixtures/content'),
      outDir: resolve(root, 'generated/fixture-data'),
      onTapDir: resolve(root, 'x/on-tap'),
    });
  });

  it('thiếu giá trị thì báo lỗi', () => {
    expect(() => parseCliArgs(['--out'], root)).toThrow('Thiếu giá trị cho --out');
    expect(() => parseCliArgs(['--content', '--out', 'x'], root)).toThrow('Thiếu giá trị cho --content');
  });

  it('tham số lạ thì báo lỗi', () => {
    expect(() => parseCliArgs(['--x'], root)).toThrow('Tham số không hợp lệ: --x');
  });
});
