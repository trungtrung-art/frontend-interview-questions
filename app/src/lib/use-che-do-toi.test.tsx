import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryStore } from '../storage/memory';
import { renderWithApp } from '../test/render';
import { CAI_DAT_MAC_DINH, type GiaoDien } from './types';
import { useCheDoToi } from './use-che-do-toi';

function HienThi() {
  return <p>{useCheDoToi() ? 'tối' : 'sáng'}</p>;
}

type Nghe = (e: { matches: boolean }) => void;

/** jsdom không có matchMedia: gắn bản giả, trả về hàm đổi chế độ của hệ thống. */
function giaMatchMedia(toiBanDau: boolean): (toi: boolean) => void {
  const nghe = new Set<Nghe>();
  const mq = {
    matches: toiBanDau,
    addEventListener: (_: string, f: Nghe) => {
      nghe.add(f);
    },
    removeEventListener: (_: string, f: Nghe) => {
      nghe.delete(f);
    },
  };
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: () => mq });
  return (toi) => {
    mq.matches = toi;
    for (const f of nghe) f({ matches: toi });
  };
}

afterEach(() => {
  Reflect.deleteProperty(window, 'matchMedia');
});

const kho = (giaoDien: GiaoDien) => createMemoryStore({ caiDat: { ...CAI_DAT_MAC_DINH, giaoDien } });

describe('useCheDoToi', () => {
  it('theo hệ thống: đọc prefers-color-scheme và cập nhật khi hệ thống đổi', async () => {
    const doi = giaMatchMedia(true);
    renderWithApp(<HienThi />, { store: kho('he-thong') });
    expect(await screen.findByText('tối')).toBeInTheDocument();
    act(() => {
      doi(false);
    });
    // Effect đăng ký nghe có thể chạy sau act (render đầu xảy ra ngoài act khi kho tải xong); hook đọc lại matches lúc đăng ký.
    expect(await screen.findByText('sáng')).toBeInTheDocument();
  });

  it('cài đặt Sáng hoặc Tối thắng cài đặt hệ thống', async () => {
    giaMatchMedia(true);
    const { unmount } = renderWithApp(<HienThi />, { store: kho('sang') });
    expect(await screen.findByText('sáng')).toBeInTheDocument();
    unmount();
    giaMatchMedia(false);
    renderWithApp(<HienThi />, { store: kho('toi') });
    expect(await screen.findByText('tối')).toBeInTheDocument();
  });

  it('không có matchMedia: coi như sáng', async () => {
    renderWithApp(<HienThi />, { store: kho('he-thong') });
    expect(await screen.findByText('sáng')).toBeInTheDocument();
  });
});
