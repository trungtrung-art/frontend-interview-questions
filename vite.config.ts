import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const fromRoot = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/**
 * --mode quyết định hai thứ:
 *   có chữ "offline" → gộp mọi thứ vào một index.html (chạy được qua file://)
 *   có chữ "fixture" → dùng dữ liệu fixture (generated/fixture-data), dành cho E2E
 * production → dist/ · offline → dist-offline/ · fixture → dist-fixture/ · fixture-offline → dist-fixture-offline/
 */
export default defineConfig(({ mode }) => {
  const offline = mode.includes('offline');
  const fixture = mode.includes('fixture');
  const outDir = `dist${fixture ? '-fixture' : ''}${offline ? '-offline' : ''}`;
  return {
    root: fromRoot('app'),
    base: './',
    plugins: [react(), ...(offline ? [viteSingleFile()] : [])],
    resolve: {
      alias: { '@data': fromRoot(fixture ? 'generated/fixture-data' : 'generated/data') },
    },
    build: { outDir: fromRoot(outDir), emptyOutDir: true },
  };
});
