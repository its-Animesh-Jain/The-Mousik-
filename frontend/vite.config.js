import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  if (mode === 'production') {
    let apiUrl
    try {
      apiUrl = new URL(env.VITE_API_URL)
    } catch (_) {
      throw new Error('Set VITE_API_URL to the production backend HTTPS origin before building')
    }

    if (
      apiUrl.protocol !== 'https:' ||
      !apiUrl.hostname ||
      apiUrl.pathname !== '/' ||
      apiUrl.search ||
      apiUrl.hash ||
      apiUrl.username ||
      apiUrl.password
    ) {
      throw new Error('VITE_API_URL must be an HTTPS backend origin without a path')
    }
  }

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': {
          target: 'http://localhost:8000',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  }
})
