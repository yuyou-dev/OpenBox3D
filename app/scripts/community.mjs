import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {groupState} from '../src/config/community.js';

const folder = fileURLToPath(new URL('../../docs/community/', import.meta.url));
export const sha256 = data => createHash('sha256').update(data).digest('hex');
export function groupAsset(directory = folder, now = Date.now()) {
  const settings = JSON.parse(readFileSync(resolve(directory,'group.json'),'utf8'));
  const state = groupState(settings,now);
  if (state !== 'active') return {settings,state};
  const file = resolve(directory,'wecom-group.png');
  if (!existsSync(file)) return {settings,state:'missing'};
  const bytes = readFileSync(file);
  if (sha256(bytes) !== settings.sha256) return {settings,state:'invalid'};
  return {settings,state,bytes,name:'group/openbox3d-'+settings.sha256.slice(0,16)+'.png'};
}

// Only an enabled, current, hash-checked crop can enter the client.
export function communityImage(){
  const {settings,state,name,bytes} = groupAsset();
  if (state === 'invalid' || state === 'missing') console.warn('Community image unavailable, using the feedback links.');
  return {
    name:'openbox3d-community-image',
    config: () => ({define:{__OPENBOX3D_GROUP__:JSON.stringify({...settings,state,name})}}),
    generateBundle(){
      if (bytes) this.emitFile({type:'asset',fileName:name,source:bytes});
    },
    configureServer(server){
      if (bytes) server.middlewares.use('/'+name,(_req,res)=>{
        res.writeHead(200,{'Content-Type':'image/png'});res.end(bytes);
      });
    }
  };
}
