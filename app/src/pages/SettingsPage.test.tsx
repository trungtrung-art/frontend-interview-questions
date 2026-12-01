import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { docText } from '../lib/backup';
import type { TheOn } from '../lib/types';
import { createMemoryStore } from '../storage/memory';
import { renderWithApp } from '../test/render';
import { SettingsPage } from './SettingsPage';

const THE: TheOn = {
  soLanOn: 1,
  diemGanNhat: 2,
  khoangNgay: 3,
  hanOn: '2026-11-29',
  lichSu: [{ thoiDiem: '2026-11-26T02:00:00.000Z', diem: 2 }],
};

const fileSaoLuu = (tienDo: Record<string, TheOn>) =>
  new File([JSON.stringify({ phienBan: 1, xuatLuc: '2026-11-26T03:00:00.000Z', tienDo, theTuVung: {} })], 'sao-luu.json', {
    type: 'application/json',
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SettingsPage', () => {
  it('đổi giao diện và ngôn ngữ', async () => {
    const { store, user } = renderWithApp(<SettingsPage />);
    await user.click(await screen.findByRole('radio', { name: 'Tối' }));
    expect(document.documentElement.dataset.theme).toBe('toi');
    await user.click(screen.getByRole('radio', { name: 'English' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    await waitFor(async () => expect((await store.load()).caiDat).toEqual({ ngonNgu: 'en', giaoDien: 'toi', phimTat: true }));
  });

  it('tắt phím tắt một phím: lưu phimTat = false', async () => {
    const { store, user } = renderWithApp(<SettingsPage />);
    const box = await screen.findByRole('checkbox', { name: 'Phím tắt một phím (Space, 1/2/3)' });
    expect(box).toBeChecked();
    await user.click(box);
    expect(box).not.toBeChecked();
    await waitFor(async () => expect((await store.load()).caiDat?.phimTat).toBe(false));
  });

  it('xuất file sao lưu có phienBan và tiến độ', async () => {
    const blobs: Blob[] = [];
    URL.createObjectURL = (obj: Blob | MediaSource) => {
      blobs.push(obj as Blob);
      return 'blob:sao-luu';
    };
    URL.revokeObjectURL = () => undefined;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    const { user } = renderWithApp(<SettingsPage />, { store: createMemoryStore({ tienDo: { 'fx-01': THE } }) });
    await user.click(await screen.findByRole('button', { name: 'Xuất file sao lưu' }));

    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('on-tap-2026-11-26.json');
    expect(JSON.parse(await docText(blobs[0]))).toMatchObject({ phienBan: 1, tienDo: { 'fx-01': THE } });
  });

  it('file sai cấu trúc: báo lý do, dữ liệu hiện có không bị đụng', async () => {
    const store = createMemoryStore({ tienDo: { 'fx-01': THE } });
    const { user } = renderWithApp(<SettingsPage />, { store });
    await user.upload(
      await screen.findByLabelText('File sao lưu'),
      new File(['{"phienBan":1}'], 'hong.json', { type: 'application/json' }),
    );
    await user.click(screen.getByRole('button', { name: 'Nhập' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không nhập được: cấu trúc không hợp lệ');
    expect((await store.load()).tienDo).toEqual({ 'fx-01': THE });
  });

  it('ghi đè: thay toàn bộ tiến độ', async () => {
    const store = createMemoryStore({ tienDo: { 'fx-01': THE } });
    const { user } = renderWithApp(<SettingsPage />, { store });
    await user.upload(await screen.findByLabelText('File sao lưu'), fileSaoLuu({ 'fx-02': THE }));
    await user.click(screen.getByRole('radio', { name: 'Ghi đè toàn bộ' }));
    await user.click(screen.getByRole('button', { name: 'Nhập' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Đã nhập sao lưu.');
    expect((await store.load()).tienDo).toEqual({ 'fx-02': THE });
  });

  it('gộp (mặc định): giữ cả hai', async () => {
    const store = createMemoryStore({ tienDo: { 'fx-01': THE } });
    const { user } = renderWithApp(<SettingsPage />, { store });
    await user.upload(await screen.findByLabelText('File sao lưu'), fileSaoLuu({ 'fx-02': THE }));
    await user.click(screen.getByRole('button', { name: 'Nhập' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Đã nhập sao lưu.');
    expect(Object.keys((await store.load()).tienDo).sort()).toEqual(['fx-01', 'fx-02']);
  });

  it('ghi kho lỗi khi nhập: báo lỗi, tiến độ hiện tại không đổi, không có rejection', async () => {
    const store = createMemoryStore({ tienDo: { 'fx-01': THE } });
    vi.spyOn(store, 'replaceAll').mockRejectedValue(new Error('hỏng'));
    const { user } = renderWithApp(<SettingsPage />, { store });
    await user.upload(await screen.findByLabelText('File sao lưu'), fileSaoLuu({ 'fx-02': THE }));
    await user.click(screen.getByRole('button', { name: 'Nhập' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không đọc hoặc ghi được dữ liệu. Tiến độ hiện tại không đổi.');
    expect((await store.load()).tienDo).toEqual({ 'fx-01': THE });
    expect(screen.queryByText('Đã nhập sao lưu.')).toBeNull();
  });

  it('chọn file mới thì xoá thông báo cũ', async () => {
    const { user } = renderWithApp(<SettingsPage />);
    await user.click(await screen.findByRole('button', { name: 'Nhập' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Hãy chọn một file.');
    await user.upload(screen.getByLabelText('File sao lưu'), fileSaoLuu({ 'fx-02': THE }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('chưa chọn file', async () => {
    const { user } = renderWithApp(<SettingsPage />);
    await user.click(await screen.findByRole('button', { name: 'Nhập' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Hãy chọn một file.');
  });

  it('ngôn ngữ, giao diện, chế độ nhập là nhóm radio dạng viên thuốc; phím tắt là công tắc', async () => {
    renderWithApp(<SettingsPage />);
    expect(await screen.findByRole('group', { name: 'Ngôn ngữ' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Giao diện' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Khi nhập' })).toBeInTheDocument();
    expect(screen.getByText('English')).toHaveAttribute('lang', 'en');
    expect(screen.getByText('English')).toHaveClass('rounded-full');
    expect(screen.getByRole('checkbox', { name: 'Phím tắt một phím (Space, 1/2/3)' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Xuất file sao lưu' }).querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

  it('ô chọn file: tên truy cập "File sao lưu", tên file đã chọn nằm trong mô tả', async () => {
    const { user } = renderWithApp(<SettingsPage />);
    const input = await screen.findByLabelText('File sao lưu');
    expect(input).toHaveAccessibleName('File sao lưu');
    expect(input).toHaveAccessibleDescription('Chưa chọn file');
    await user.upload(input, fileSaoLuu({ 'fx-02': THE }));
    expect(input).toHaveAccessibleDescription('sao-luu.json');
  });
});
