import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// jsdom không đo được kích thước SVG nên mermaid thật không chạy được ở đây.
// Kiểm tra cú pháp sơ đồ thật nằm ở app/e2e/mermaid.spec.ts.
vi.mock('mermaid', () => ({
  default: {
    initialize: () => undefined,
    render: async (id: string) => ({ svg: `<svg data-testid="mermaid-svg" id="${id}"></svg>` }),
  },
}));

afterEach(() => {
  cleanup();
  window.location.hash = '';
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('lang');
});
