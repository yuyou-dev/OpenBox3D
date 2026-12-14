import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { checkPrivatePath, dataDir } from './server/config.mjs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const examples = ['tea', 'mist', 'cocoa']
// Vite maps a zero development port to its shared default. Ask the OS instead.
const host='127.0.0.1'
const notices = 'THIRD-PARTY-NOTICES.txt'
const noticesFile = resolve(root, 'docs', notices)
function unusedPort(){
  return new Promise((done,reject)=>{
    const socket=createServer().once('error',reject)
    socket.listen(0,host,()=>{
      const {port}=socket.address()
      socket.close(()=>done(port))
    })
  })
}

export default defineConfig(async({mode,command})=>({
  server: {host, port:command==='serve'?await unusedPort():0, strictPort:true,
    fs:{allow:[resolve(root,'app'),resolve(root,'node_modules')]}},
  preview: {host,port:0},
  build: { outDir: '../dist', emptyOutDir: true },
  define: { __LOCAL__: JSON.stringify(mode === 'production' && command === 'build') },
  plugins: [react(), {
    name:'portable-examples',
    configResolved() {
      checkPrivatePath(dataDir)
      if(process.env.OPENBOX3D_PROFILE)checkPrivatePath(process.env.OPENBOX3D_PROFILE)
    },
    configureServer(server) {
      server.middlewares.use((req,res,next) => {
        if (req.url !== '/'+notices) return next()
        res.setHeader('Content-Type','text/plain; charset=utf-8')
        import('node:fs').then(fs=>fs.createReadStream(noticesFile).on('error',next).pipe(res))
      })
      server.middlewares.use('/examples', (req,res,next) => {
        const name = req.url.slice(1)
        if (!examples.some(id=>name===id+'.boxproj')) return next()
        res.setHeader('Content-Type','application/json')
        import('node:fs').then(fs=>fs.createReadStream(resolve(root,'examples',name)).on('error',next).pipe(res))
      })
    },
    writeBundle({dir}) {
      copyFileSync(noticesFile,resolve(dir,notices))
      mkdirSync(resolve(dir,'examples'),{recursive:true})
      for(const id of examples) {
        const file = 'examples/'+id+'.boxproj'
        copyFileSync(resolve(root,file),resolve(dir,file))
      }
    }
  }]
}))
