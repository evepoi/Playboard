import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const revision = process.env.VITE_BUILD_REVISION || 'local'
const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
  .format(new Date())
  .replaceAll('-', '.')

export default defineConfig({
  base: './',
  plugins: [
    vue(),
    {
      name: 'playboard-revision',
      transformIndexHtml(html) {
        return html.replace('BUILD_REVISION', revision)
      },
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'revision.txt',
          source: revision + '\n',
        })
      },
    },
  ],
  define: { __BUILD_DATE__: JSON.stringify(date), __PB_BUILD_REVISION__: JSON.stringify(revision) },
})
