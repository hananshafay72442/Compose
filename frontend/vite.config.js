import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { routePaths } from './src/app/routePaths.js'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { startupMarkup } from './src/app/startupMarkup.js'

export default defineConfig({
  resolve: {
    alias: {
      // Use the decoder that can run without the DOM inside the highlighting worker.
      'decode-named-character-reference': fileURLToPath(import.meta.resolve('decode-named-character-reference')),
    },
  },
  build: { license: { fileName: 'assets/third-party-licenses.txt' } },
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
    name: 'compose-pdf-assets',
    apply: 'build',
    generateBundle() {
      // PDF.js resolves these names at runtime. Serve them locally and only fetch what the file needs.
      const root = new URL('./node_modules/pdfjs-dist/', import.meta.url)
      const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
      const assets = ['cmaps', 'standard_fonts', 'wasm'].flatMap(dir =>
        readdirSync(new URL(dir, root)).map(file => dir + '/' + file))
      for (const file of ['LICENSE', ...assets]) {
        this.emitFile({ type: 'asset', fileName: `assets/pdfjs-${version}/${file}`, source: readFileSync(new URL(file, root)) })
      }
    },
  }, {
    name: 'compose-route-paths',
    generateBundle() {
      // Vite's main bundle notice excludes the math worker and font assets.
      const notices = ['unicodemathml', 'temml', '@fontsource/stix-two-math'].map(name =>
        name + '\n' + readFileSync(new URL('./node_modules/' + name + '/LICENSE', import.meta.url), 'utf8')
      )
      this.emitFile({ type:'asset', fileName:'assets/equation-licenses.txt', source:notices.join('\n\n') })
      // The code highlighting worker also ships its own dependencies.
      const codePreviewNotices = [
        'refractor', 'hastscript', 'comma-separated-tokens', 'hast-util-parse-selector',
        'property-information', 'space-separated-tokens', 'parse-entities',
        'character-entities-legacy', 'character-reference-invalid', 'decode-named-character-reference',
        'character-entities', 'is-alphanumerical', 'is-alphabetical', 'is-decimal', 'is-hexadecimal',
      ].map(name => name + '\n' + readFileSync(new URL('./node_modules/' + name + '/license', import.meta.url), 'utf8'))
      this.emitFile({ type:'asset', fileName:'assets/code-preview-licenses.txt', source:codePreviewNotices.join('\n\n') })
      const offline = readFileSync(new URL('./src/pages/errors/offline.html', import.meta.url), 'utf8');
      const css = ['./src/styles/tokens.css', './src/styles/palettes.css', './src/pages/errors/ErrorPage.module.css'].map(path => readFileSync(new URL(path, import.meta.url), 'utf8')).join('\n');
      const logo = readFileSync(new URL('./public/compose-fold.svg', import.meta.url), 'utf8');
      this.emitFile({type: 'asset', fileName: 'offline.html', source: offline.replace('<!-- offline-styles -->', () => css).replace('<!-- offline-brand -->', () => logo)});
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
