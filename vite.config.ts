import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

function normalizeLocalCookie(header: string): string {
  return header
    .replace(/;\s*Secure/gi, '')
    .replace(/;\s*Domain=[^;]+/gi, '')
    .replace(/;\s*SameSite=None/gi, '; SameSite=Lax')
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const proxyTarget = env.VITE_API_PROXY_TARGET?.trim()
  const ngrokHeader = proxyTarget?.includes('ngrok')
    ? { 'ngrok-skip-browser-warning': 'true' }
    : undefined

  return {
    plugins: [react(), tailwindcss()],
    optimizeDeps: {
      entries: ['index.html']
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src')
      }
    },
    preview: {
      allowedHosts: ['.ngrok-free.dev', '.ngrok.io', 'localhost', '127.0.0.1']
    },
    server: proxyTarget
      ? {
          proxy: {
            '/api': {
              target: proxyTarget,
              changeOrigin: true,
              headers: ngrokHeader,
              configure: (proxy) => {
                proxy.on('proxyRes', (proxyRes) => {
                  const cookies = proxyRes.headers['set-cookie']
                  if (Array.isArray(cookies)) {
                    proxyRes.headers['set-cookie'] = cookies.map(normalizeLocalCookie)
                  }
                })
              }
            },
            '/socket.io': {
              target: proxyTarget,
              changeOrigin: true,
              ws: true,
              headers: ngrokHeader
            }
          }
        }
      : undefined
  }
})
