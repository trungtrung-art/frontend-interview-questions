import type { LoaiBangChung } from './content-types';

export const EV_ICON: Record<LoaiBangChung, string> = { chay: '🧪', nguon: '📖', 'chua-kiem': '💭' };

export const EV_LABEL: Record<'vi' | 'en', Record<LoaiBangChung, string>> = {
  vi: { chay: 'đã chạy', nguon: 'có nguồn', 'chua-kiem': 'chưa kiểm' },
  en: { chay: 'reproduced', nguon: 'sourced', 'chua-kiem': 'unverified' },
};
