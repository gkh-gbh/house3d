import { defineConfig } from 'vite';

// base: './' 一定要留着：
// 部署到 GitHub Pages / 子路径 / 本地 file 服务时，绝对路径 /assets/... 会 404。
export default defineConfig({
  base: './',
  server: {
    port: 5173,
    host: true,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        // three 单独拆包，改动业务代码时它的浏览器缓存不会失效
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
});
