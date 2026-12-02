// Сборка шаблона: исходник — app/, результат — ui/ (его берёт yadro-pack в пакет). Шаблон живёт в рамке по адресу
// /apps/main/ui/index.html, поэтому адреса файлов — относительные. Библиотеку моста берём с ядра (/core/yadro.js), а не
// из сборки: протокол всегда совпадает с ядром. Встроенных скриптов нет — CSP файлов приложения их не пустит.
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'app',
  base: './',
  plugins: [react()],
  build: {
    outDir: '../ui',
    emptyOutDir: true,
    assetsDir: 'assets',
    sourcemap: false,
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
    rollupOptions: { external: ['/core/yadro.js'] },
  },
});
