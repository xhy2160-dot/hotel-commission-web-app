import { fileURLToPath, URL } from 'node:url'
import AutoImport from 'unplugin-auto-import/vite';

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
    AutoImport({
      dirs: ['./src/composables'],
    }),
  ],
  optimizeDeps: {
    include: ['simple-calendar-js']
  },
  resolve: {
    alias: {
      'vue': 'vue/dist/vue.esm-bundler.js',
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    proxy: {
      '/webapp': {
        target: process.env.VITE_PROXY_TARGET || 'https://miniapp2.flyingkite.site', // LOCAL AUDIT: set VITE_PROXY_TARGET=http://127.0.0.1:3000 to use the local backend
        changeOrigin: true,
        secure: true,
        configure(proxy) {
          proxy.on('proxyRes', (proxyRes) => {
            const cookies = proxyRes.headers['set-cookie']
            if (!cookies) return
            proxyRes.headers['set-cookie'] = cookies.map((cookie) =>
              cookie
                .replace(/;\s*Domain=[^;]+/gi, '')
                .replace(/;\s*SameSite=None/gi, '; SameSite=Lax')
                .replace(/;\s*Secure/gi, '')
            )
          })
        },
      },
    },
  },
})
