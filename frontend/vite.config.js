import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Frontend calls /api/...; in dev this forwards to the Express backend.
    proxy: { '/api': process.env.API_PROXY_TARGET || 'http://127.0.0.1:4000' },
  },
})
