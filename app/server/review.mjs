import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {DATA_DIR} from './paths.mjs';
import {assertProject} from '../src/projects/validate.js';
import {preflightSavedProject} from './print/preflight.mjs';

export function registerReviewApi(server, {directory=DATA_DIR}={}) {
  server.middlewares.use(async (req,res,next)=>{
    const url=new URL(req.url,'http://127.0.0.1');
    const match=/^\/api\/review\/([\w-]{1,80})$/.exec(url.pathname);
    if(!match||req.method!=='GET')return next();
    const send=(status,value)=>{
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify(value));
    };
    try {
      const bytes=await readFile(path.join(directory,'projects',match[1]+'.json'));
      const revision=createHash('sha256').update(bytes).digest('hex');
      if (url.searchParams.get('revision')!==revision) return send(409,{error:'工程已更新，请重新打开后再核验。'});
      const project=assertProject(JSON.parse(bytes),match[1]);
      send(200,{revision,preflight:await preflightSavedProject(project,directory)});
    } catch(error) {
      send(error.code==='ENOENT'?404:422,{error:error.code==='ENOENT'?'找不到已保存工程':error.message});
    }
  });
}
