import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  base:
    mode === 'github-pages'
      ? '/3D-Virtual-Tour-and-Interior-Planning-Platform-using-Computer-Vision/'
      : '/',
  plugins: [react()],
  server: {
    port: 3000,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
  preview: {
    port: 3000,
    strictPort: true,
  },
}))
