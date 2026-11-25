import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:5000',
      '/collab': { target: 'ws://127.0.0.1:1234', ws: true },
      '/socket.io': { target: 'http://127.0.0.1:5000', ws: true },
    },
  },
})
