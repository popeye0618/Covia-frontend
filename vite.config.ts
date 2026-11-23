import { defineConfig } from 'vite'

const proxy = { '/api': process.env.COVIA_API_ORIGIN || 'http://127.0.0.1:8080' }

export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 3000,
    proxy,
  },
  preview: { proxy },
})
