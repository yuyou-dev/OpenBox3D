import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const examples = ['tea', 'mist', 'cocoa']
const local = { host: '127.0.0.1', port: 0 }

export default defineConfig(({mode,command})=>({
  server: local, preview: local,
  build: { outDir: '../dist', emptyOutDir: true },
  define: { __LOCAL__: JSON.stringify(mode === 'production' && command === 'build') },
  plugins: [react(), {
    name:'portable-examples',
    configureServer(server) {
      server.middlewares.use('/examples', (req,res,next) => {
        const name = req.url.slice(1)
        if (!examples.some(id=>name===id+'.boxproj')) return next()
        res.setHeader('Content-Type','application/json')
        import('node:fs').then(fs=>fs.createReadStream(resolve(root,'examples',name)).on('error',next).pipe(res))
      })
    },
    writeBundle({dir}) {
      mkdirSync(resolve(dir,'examples'),{recursive:true})
      for(const id of examples) {
        const file = 'examples/'+id+'.boxproj'
        copyFileSync(resolve(root,file),resolve(dir,file))
      }
    }
  }]
}))
