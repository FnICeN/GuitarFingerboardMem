import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

const { FM_CERT, FM_KEY } = process.env
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5196,
    strictPort: true,
  },
  preview: {
    https: FM_CERT && FM_KEY ? { cert: readFileSync(FM_CERT), key: readFileSync(FM_KEY) } : undefined,
  },
})
