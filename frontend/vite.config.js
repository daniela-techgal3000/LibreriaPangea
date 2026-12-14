
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    const { VITE_API_URL } = loadEnv(mode, process.cwd(), 'VITE_')
    if (!URL.canParse(VITE_API_URL) || new URL(VITE_API_URL).protocol !== 'https:' ||
        VITE_API_URL !== new URL(VITE_API_URL).origin + '/api') {
      throw new Error('Set VITE_API_URL to https://<backend-host>/api')
    }
  }
  return config
})

const config = {
  plugins: [
    react(),
    tailwindcss(),
  ],

  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
}

