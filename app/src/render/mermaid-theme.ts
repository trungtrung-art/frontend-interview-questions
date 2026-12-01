/** themeVariables cho theme 'base' của Mermaid. */
export interface MauSoDo {
  darkMode: boolean;
  background: string;
  primaryColor: string;
  primaryTextColor: string;
  primaryBorderColor: string;
  secondaryColor: string;
  tertiaryColor: string;
  lineColor: string;
  textColor: string;
  fontFamily: string;
}

/** Màu nào của sơ đồ lấy từ token nào (tên trong tokens.css, bỏ tiền tố --color-). Test so khớp từng cặp. */
export const TOKEN_SO_DO = {
  background: 'be-mat-2',
  primaryColor: 'be-mat',
  primaryTextColor: 'chu',
  primaryBorderColor: 'nhom-loi',
  secondaryColor: 'nhom-ngoai-nhat',
  tertiaryColor: 'nhom-ai-nhat',
  lineColor: 'chu-phu',
  textColor: 'chu',
} as const;

const FONT = "'Be Vietnam Pro', ui-sans-serif, system-ui, sans-serif";

/**
 * Giá trị đã tính sẵn từ tokens.css. Không đọc getComputedStyle lúc chạy: khi đổi cài đặt,
 * effect của RichHtml chạy trước effect đặt data-theme của ProgressProvider.
 */
export const MAU_SO_DO: { sang: MauSoDo; toi: MauSoDo } = {
  sang: {
    darkMode: false,
    background: '#ede9fe',
    primaryColor: '#ffffff',
    primaryTextColor: '#1e1b4b',
    primaryBorderColor: '#7c3aed',
    secondaryColor: '#ccfbf1',
    tertiaryColor: '#fce7f3',
    lineColor: '#4c4766',
    textColor: '#1e1b4b',
    fontFamily: FONT,
  },
  toi: {
    darkMode: true,
    background: '#2a2540',
    primaryColor: '#1f1b2e',
    primaryTextColor: '#ede9fe',
    primaryBorderColor: '#a78bfa',
    secondaryColor: '#123b37',
    tertiaryColor: '#4a1530',
    lineColor: '#b9b3d4',
    textColor: '#ede9fe',
    fontFamily: FONT,
  },
};
