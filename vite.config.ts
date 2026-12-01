import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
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
    plugins: [tailwindcss(), react(), ...(offline ? [viteSingleFile()] : [])],
    resolve: {
      alias: { '@data': fromRoot(fixture ? 'generated/fixture-data' : 'generated/data') },
    },
    // Chunk elk của mermaid ~1,5 MB và chỉ tải khi trang có sơ đồ; nâng ngưỡng để cảnh báo thật không bị lấp.
    build: { outDir: fromRoot(outDir), emptyOutDir: true, chunkSizeWarningLimit: 2000 },
  };
});
