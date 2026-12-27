import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [{
    name: 'distribution-licenses',
    apply: 'build',
    generateBundle() {
      for (const fileName of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
        const source = readFileSync(new URL(fileName, import.meta.url), 'utf8')
        this.emitFile({ type: 'asset', fileName, source })
      }
    },
  }],
})
