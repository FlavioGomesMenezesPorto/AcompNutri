import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    // App instalável no computador (Chrome/Edge → "Instalar AcompSaúde").
    // No APK (mode android) não entra: lá os arquivos já vêm dentro do app.
    mode !== 'android' &&
      VitePWA({
        registerType: 'autoUpdate', // versão nova publicada no Render → o app se atualiza sozinho
        injectRegister: 'script',
        includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
        manifest: {
          id: '/',
          // FLAVIO - 30/12/26 - início
          name: 'AcompSaúde',
          short_name: 'AcompSaúde',
          // FLAVIO - 30/12/26 - fim
          description: 'Acompanhamento nutricional: hábitos, diário e resumos entre o paciente e o nutricionista.',
          lang: 'pt-BR',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          background_color: '#f7f7f5',
          theme_color: '#5f7f64',
          categories: ['health', 'medical', 'lifestyle'],
          icons: [
            { src: '/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          navigateFallback: '/index.html',
          // a política fica fora do app, e nada da API é guardado em cache (dados sempre atualizados)
          navigateFallbackDenylist: [/^\/privacidade\.html/, /^\/api\//],
          cleanupOutdatedCaches: true,
        },
      }),
  ],
  server: {
    port: 5180,
    // em desenvolvimento, /api vai para a API local (pasta server/)
    proxy: { '/api': process.env.VITE_DEV_API_PROXY || 'http://localhost:3000' },
  },
}))
