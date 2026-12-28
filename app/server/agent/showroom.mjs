import {reviewSizeOf} from '../../src/export/delivery.js';
import {boxCatalogEntryOf,reviewOnly} from '../../src/catalog/boxCatalog.js';
import {projectBoxOf} from '../../src/projects/validate.js';
import {checkOpening} from '../../src/catalog/assortment.js';
// Local read-only display of immutable plans and exact project revisions.
// Store references only. Changing a project requires composing a new view.
import {randomUUID,createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {z} from 'zod';
import {readPlan,designDiff} from '../agent-plans.mjs';
import {PHOTO_FRAMES} from '../../src/render3d/photoFrame.js';
import {sceneFields} from './lighting.mjs';
import {sceneForShot} from '../../src/render3d/rig.js';

const uuid=z.string().uuid(),sha=z.string().regex(/^[a-f0-9]{64}$/);
export const displayFields={
  items:z.array(z.strictObject({id:z.string().regex(/^[\w-]{1,80}$/).optional(),revision:sha.optional(),planId:uuid.optional(),digest:sha.optional(),opening:z.number().min(0).max(100).optional()})).min(1).max(4),
  gapMm:z.number().min(0).max(200).optional(),
  ...sceneFields,
  view:z.union([z.enum(['shelf','angle','back','overhead','hero']),z.strictObject({
    azimuth:z.number().min(-180).max(180),elevation:z.number().min(-89.9).max(89.9),
    fill:z.number().min(.3).max(1).optional(),ortho:z.boolean().optional()
  })]).optional(),
  aspect:z.enum(Object.keys(PHOTO_FRAMES)).optional(),
  render:z.enum(['webgl','cycles']).optional(),
  fold:z.number().min(0).max(100).optional()
};
const displayDir=(root,id)=>path.join(root,'agent','showroom',uuid.parse(id));

async function resolveItem(directory,item) {
  if(item.planId && item.digest && !item.id && !item.revision) {
    const plan=await readPlan({directory},item);
    if(plan.action==='delete') throw Error('删除计划没有可展示的图稿');
    return plan.project;
  }
  if(!item.id || !item.revision || item.planId || item.digest) throw Error('每项只能提供 id/revision 或 planId/digest 一对');
  const bytes=await fs.readFile(path.join(directory,'projects',item.id+'.json'));
  if(createHash('sha256').update(bytes).digest('hex')!==item.revision)throw Error('陈列工程已改稿，请读取最近修订后重新组合');
  const project=JSON.parse(bytes);
  return project;
}
export async function resolveDisplay(directory,input) {
  const recipe=z.object(displayFields).parse(input);
  const projects=await Promise.all(recipe.items.map(ref=>resolveItem(directory,ref)));
  for(const [i,p] of projects.entries()){
    checkOpening(p.box.tpl,recipe.items[i].opening,recipe.fold);
    p.meta.thumbnail='';
  }
  const sizes=projects.map(({box})=>{
    const {dimensionsMm,dimensionAxes,dimensionBasis,label}=reviewSizeOf(projectBoxOf(box));
    return {dimensionsMm,dimensionAxes,dimensionBasis,label,
      ...(reviewOnly(boxCatalogEntryOf(box.tpl))&&{proofOnly:true,productionAllowed:false})};
  });
  return {recipe,projects,sizes,scene:sceneForShot(projects[0].scene,recipe)};
}
export async function saveDisplay(directory,recipe) {
  const displayId=randomUUID(),dir=displayDir(directory,displayId);
  await fs.mkdir(dir,{recursive:true});
  await fs.writeFile(path.join(dir,'recipe.json'),JSON.stringify(recipe));
  return displayId;
}
export async function composeDisplay(agent,input) {
  const {recipe,projects,sizes}=await resolveDisplay(agent.directory,input);
  const displayId=await saveDisplay(agent.directory,recipe);
  const items=projects.map((p,i)=>({...recipe.items[i],name:p.meta.name,tpl:p.box.tpl,draft:!!recipe.items[i].planId,
    ...sizes[i],layers:p.design.layers.length,
    ...(i && {comparedToFirst:designDiff(projects[0],p)})}));
  return {ok:true,displayId,items,openUrl:`${agent.origin}/?display=${displayId}`};
}
export async function displayResult(directory,id) {
  const dir=displayDir(directory,id);
  const recipe=JSON.parse(await fs.readFile(path.join(dir,'recipe.json'),'utf8'));
  const files=(await fs.readdir(dir)).filter(f=>f.endsWith('.png')).sort().map(f=>({name:f,path:path.join(dir,f),url:`/api/agent-previews/${id}/${f}`}));
  return {ok:true,displayId:id,recipe,files};
}
export function registerShowroom(server,directory) {
  server.middlewares.use(async(req,res,next)=>{
    const url=new URL(req.url,'http://box3d.local');
    if(!url.pathname.startsWith('/api/agent-previews/'))return next();
    const [id,file]=url.pathname.slice('/api/agent-previews/'.length).split('/');
    const send=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
    try {
      const dir=displayDir(directory,id);
      if(file && !/^(shelf|angle|back|overhead|camera|hero|cycles)-\d{13}\.png$/.test(file)) throw Error('未知陈列图');
      if(req.method==='GET' && file) {
        const data=await fs.readFile(path.join(dir,file));
        res.writeHead(200,{'Content-Type':'image/png'});res.end(data);return;
      }
      const recipe=JSON.parse(await fs.readFile(path.join(dir,'recipe.json'),'utf8'));
      const display=await resolveDisplay(directory,recipe);
      if(req.method==='GET'){
        const photo=(await fs.readdir(dir)).filter(f=>/^cycles-\d{13}\.png$/.test(f)).sort().at(-1);
        return send(200,{ok:true,...display,photo});
      }
      if(req.method!=='POST' || !file)throw Error('需要通过预览页保存画面');
      const data=[];let length=0;
      for await (const chunk of req) {
        length+=chunk.length;
        if(length>24*1024*1024)throw Error('陈列图超过 24 MB');
        data.push(chunk);
      }
      const image=Buffer.concat(data);
      const {format,width,height}=await sharp(image,{limitInputPixels:16_000_000}).metadata();
      if(format!=='png') throw Error('需要 PNG 陈列图');
      const frame=PHOTO_FRAMES[recipe.aspect];
      if(frame && (width!==frame[0] || height!==frame[1]))throw Error('图片尺寸与陈列画幅不符');
      await fs.writeFile(path.join(dir,file),image,{flag:'wx'});
      send(200,{ok:true,width,height,file});
    } catch(error) {send(400,{ok:false,error:error.message});}
  });
}
