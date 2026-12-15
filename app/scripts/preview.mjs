import {existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import sirv from 'sirv';

const root = fileURLToPath(new URL('../../dist/pages/',import.meta.url));
if (!existsSync(join(root,'index.html'))) throw Error('Build the static site with npm run build:pages first.');
const port = Number(process.env.OPENBOX3D_PREVIEW_PORT ?? 0);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid preview port.');

const prefix = '/OpenBox3D/';
const serve = sirv(root, {
  gzip:true, etag:true, single:false, extensions:['html'],
  setHeaders(res,path) {
    res.setHeader('Cache-Control', /^\/assets\/.+-[\w-]{8}\.[a-z]+(?:\.gz)?$/.test(path)
      ? 'public, max-age=31536000, immutable' : 'no-cache');
    res.setHeader('X-Content-Type-Options','nosniff');
    if (path.endsWith('.boxproj')) res.setHeader('Content-Type','application/json');
  }
});
const server = createServer((req,res)=>{
  if (req.headers.host !== '127.0.0.1:'+server.address().port) return res.writeHead(400).end();
  if (req.method!=='GET' && req.method!=='HEAD') return res.writeHead(405).end();
  const path = req.url.split('?')[0];
  if (path==='/' || path===prefix.slice(0,-1)) {
    return res.writeHead(302,{Location:prefix+req.url.slice(path.length)}).end();
  }
  const missing = () => res.writeHead(404,{'Content-Type':'text/plain'}).end('Not found');
  if (!path.startsWith(prefix)) return missing();
  req.url = req.url.slice(prefix.length-1);
  serve(req,res,missing);
});
server.listen(port,'127.0.0.1',()=>{
  console.log('http://127.0.0.1:'+server.address().port+prefix);
});
