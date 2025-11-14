import { defineConfig } from 'vite';
import { resolve } from 'path';
import dts from 'vite-plugin-dts';

export default defineConfig({
  plugins: [
    dts({
      insertTypesEntry: true,
      rollupTypes: true
    })
  ],
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      name: 'BrowserMLInference',
      formats: ['es', 'umd'],
      fileName: (format) => `browser-ml-inference.${format}.js`
    },
    rollupOptions: {
      output: {
        // Code splitting for ES modules
        manualChunks: undefined
      }
    },
    sourcemap: true,
    target: 'es2020'
  },
  server: {
    port: 3000,
    headers: {
      // Required headers for SharedArrayBuffer support
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp'
    }
  },
  preview: {
    port: 3000,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp'
    }
  }
});
