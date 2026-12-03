import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { routePaths } from './src/app/routePaths.js'
import { readFileSync } from 'node:fs'
import { startupMarkup } from './src/app/startupMarkup.js'

export default defineConfig({
  plugins: [react(), {
    name: 'compose-startup-splash',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const svg = readFileSync(new URL('./src/brand/logo/motion/violet/fold.svg', import.meta.url), 'utf8');
        return html.replace('<!-- compose-startup-markup -->', () => startupMarkup(svg));
      },
    },
  }, {
    name: 'compose-route-paths',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'route-paths.json',
        source: JSON.stringify(Object.values(routePaths)),
      })
    },
  }],
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:5000',
      '/collab': { target: 'ws://127.0.0.1:1234', ws: true },
      '/socket.io': { target: 'http://127.0.0.1:5000', ws: true },
    },
  },
})
