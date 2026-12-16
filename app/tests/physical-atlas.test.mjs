import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {physicalTriangleMapping,physicalTextureSize,bakePhysicalAtlas} from '../src/render3d/physicalAtlas.js';
import {PartTextures,partTexturePlan,PART_TEXTURE_BUDGET} from '../src/render3d/partTextures.js';
import {bakeAtlas} from '../src/render3d/bake.js';
import {withDetailAtlas} from '../src/materials/inspectionMacro.js';
import {drawLayer} from '../src/design/layers.js';
const metric=[30/114.8,114.8/30],floor=4096/646.4;
const panel=(id,x,y,w,h)=>({panelId:id,pts:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]});
const base={paperId:'coated-white',filmId:'none',grainStrength:0,bleed:3,layers:[],materialParameters:{paperOptics3d:'fiber'}};
async function canvasRun(fn){const old=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};try{return await fn();}finally{globalThis.document=old;}}
const alpha=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.filter((_,i)=>i%4===3);
const error=(a,b)=>a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;

test('真实三角形毫米Jacobian区分等距、镜像、非等距及剪切，不按面框猜测',()=>{
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([0,0,0,114.8,0,0,0,30,0],3));geo.setAttribute('uv',new T.Float32BufferAttribute([0,1,0,0,1,1],2));
 const mesh=new T.Mesh(geo);mesh.updateMatrixWorld();const face={a:0,b:1,c:2},uv=geo.attributes.uv.array;
 const actual=physicalTriangleMapping(mesh,face,uv,[0,0,114.8,30]);actual.physicalPerDesign.forEach((v,i)=>assert.ok(Math.abs(v-metric[i])<1e-5));
 const mirrored=new Float32Array([1,1,1,0,0,1]);physicalTriangleMapping(mesh,face,mirrored,[0,0,114.8,30]).physicalPerDesign.forEach((v,i)=>assert.ok(Math.abs(v-metric[i])<1e-5));
 assert.equal(physicalTriangleMapping(mesh,face,new Float32Array(6),[0,0,114.8,30]).issue,'clamped-or-degenerate-uv');
 geo.attributes.position.setXYZ(2,20,30,0);assert.equal(physicalTriangleMapping(mesh,face,uv,[0,0,114.8,30]).issue,'non-orthogonal-uv');geo.dispose();mesh.material.dispose();
});

test('A侧面矩形分配保留旧双轴下限，工作网格与最终像素都计预算',()=>{
 const p={id:'lid-right',sbb:[126.8,248.8,241.6,278.8],bleed:3},d=new Map([[p.id,{hits:25,pixelsPerMm:16,physicalPerDesign:metric}]]),plan=partTexturePlan([p],d,4096,PART_TEXTURE_BUDGET,floor).get(p.id);
 assert.deepEqual([plan.w,plan.h],[766,2205]);assert.ok(Math.min(...plan.physicalPixelsPerMm)>=16);assert.ok(Math.min(...plan.designPixelsPerMm)>=floor);
 assert.ok(plan.workPixels>plan.w*plan.h);assert.ok(Math.max(...plan.workSize)<=4096);
 assert.equal(partTexturePlan([p],d,4096,plan.w*plan.h,floor).size,0,'不能用最终像素掩盖工作中间网格');
 const small=partTexturePlan([p],d,2048,PART_TEXTURE_BUDGET,floor).get(p.id);assert.ok(small.h<=2048);assert.ok(Math.min(...small.physicalPixelsPerMm)<16,'GPU不足不得声称达到16physical');
 assert.equal(partTexturePlan([p],new Map([[p.id,{hits:25,pixelsPerMm:16,issue:'non-orthogonal-uv'}]]),4096,PART_TEXTURE_BUDGET,floor).size,0);
});

test('实际首命中自动调度仅对fiber旧裱纸启用；多映射冲突明确回退',()=>{
 const face=new T.MeshPhysicalMaterial(),root=new T.Group(),geo=new T.PlaneGeometry(114.8,30);geo.attributes.uv.array.set([1,1,1,0,0,1,0,0]);
 const mesh=new T.Mesh(geo,face);mesh.userData={sourcePanelId:'a',accessory:'rigid-tray-cover',sourcePanelIds:['a','b','c','d','e']};root.add(mesh);
 const input={...base,panels:[panel('a',0,0,114.8,30)],sbb:[0,0,114.8,30]},manager=new PartTextures({root,input,globalBounds:input.sbb,globalInner:[.001,.999],faceMaterial:face,minimumPixelsPerMm:floor});
 const camera=new T.OrthographicCamera(-57.4,57.4,15,-15,.1,500);camera.position.z=300;camera.updateMatrixWorld();let plan;manager.request=p=>{plan=p;};
 try{
  manager.updateView(camera,{getDrawingBufferSize:v=>v.set(1837,480)});assert.deepEqual([plan.get('a').w,plan.get('a').h],[766,2205]);
  input.materialParameters={paperOptics3d:'legacy'};manager.updateView(camera,{getDrawingBufferSize:v=>v.set(1837,480)});assert.equal(typeof plan.get('a'),'number');
  input.materialParameters={paperOptics3d:'fiber'};mesh.userData.sourcePanelIds=['a'];manager.updateView(camera,{getDrawingBufferSize:v=>v.set(1837,480)});assert.equal(typeof plan.get('a'),'number','生产精装保持旧路径');
  mesh.userData.sourcePanelIds=['a','b','c','d','e'];const second=new T.Mesh(geo.clone(),face);second.userData={...mesh.userData};second.position.x=150;second.scale.x=2;root.add(second);
  const conflict=new PartTextures({root,input,globalBounds:input.sbb,globalInner:[.001,.999],faceMaterial:face,minimumPixelsPerMm:floor});conflict.request=p=>{plan=p;};
  camera.left=-70;camera.right=270;camera.top=40;camera.bottom=-40;camera.updateProjectionMatrix();conflict.updateView(camera,{getDrawingBufferSize:v=>v.set(1360,320)});
  assert.equal(plan.has('a'),false);assert.equal(conflict.entries.get('a').samplingIssue,'incompatible-visible-mappings');conflict.dispose();second.geometry.dispose();
 }finally{manager.dispose();geo.dispose();face.dispose();}
});

test('物理预览副本保持图片旋转/裁切、文字、shape、sheet与未知绑定的坐标和覆盖',async()=>canvasRun(async()=>{
 const source=createCanvas(160,480),g=source.getContext('2d');g.fillStyle='#fff';g.fillRect(20,10,80,430);g.clearRect(32,80,20,100);const img=await loadImage(source.toBuffer('image/png'));
 const publicPanel=panel('a',0,0,12,12),layers=[
  {id:1,kind:'image',img,maskMode:'alpha',finish:'foil',x:1,y:2,w:7,h:5,rot:23,crop:[.1,.05,.8,.85],panelId:'a',visible:true},
  {id:2,kind:'text',content:'RIFT',x:5,y:9,size:2,scaleX:1.2,scaleY:.8,rot:-13,finish:'foil',panelId:'a',visible:true},
  {id:3,kind:'shape',x:2,y:3,w:2,h:3,rot:17,finish:'foil',panelId:'a',visible:true},
  {id:4,kind:'shape',x:-2,y:6,w:10,h:1,scope:'sheet',panelId:'other',finish:'foil',visible:true},
  {id:5,kind:'image',img,maskMode:'alpha',x:-1,y:1,w:6,h:5,panelId:'historical-id',finish:'foil',visible:true}
 ];
 const before=layers.map(l=>({...l})),input={...base,panels:[publicPanel],sbb:[0,0,12,12],layers},plan=physicalTextureSize(input.sbb,3,4096,metric,floor);let captured;
 bakePhysicalAtlas(input,plan,o=>{captured=o;const c=createCanvas(40,50);return {W:40,H:50,S:1,atlasSbb:[-1,-1,39,49],colorC:c};});
 for(let i=0;i<layers.length;i++){
  const original=layers[i],proxy=captured.layers[i],a=createCanvas(240,1000),b=createCanvas(240,1000),ca=a.getContext('2d'),cb=b.getContext('2d'),S=12;
  const clip=original.scope==='sheet'||original.panelId!=='a'?null:publicPanel.pts,transformed=clip?.map(([x,y])=>[x*metric[0],y*metric[1]]);
  ca.translate(40,80);drawLayer(ca,proxy,S,'#fff',transformed);
  cb.translate(40,80);cb.scale(...metric);
  if(original.kind==='image')drawLayer(cb,{...original,finish:'none'},S,undefined,clip);else drawLayer(cb,original,S,'#fff',clip);
  assert.ok(error(alpha(a),alpha(b))<.2,`layer${original.id} must retain original coverage`);
  assert.deepEqual(layers[i],before[i]);
 }
}));

test('只包ctx.scale的旧临时mask是负例，正式物理mask直接消费原分辨率',async()=>canvasRun(async()=>{
 const c=createCanvas(100,900),g=c.getContext('2d');g.strokeStyle='#fff';g.lineWidth=4;g.beginPath();g.moveTo(2,8);g.lineTo(97,891);g.stroke();const img=await loadImage(c.toBuffer('image/png'));
 const l={kind:'image',img,maskMode:'alpha',x:0,y:0,w:12,h:12,finish:'foil',visible:true},proxy={...l,_samplingSource:l,_samplingMetric:metric};
 const render=(layer,fill)=>{const out=createCanvas(80,900),ctx=out.getContext('2d');if(!layer._samplingSource)ctx.scale(...metric);drawLayer(ctx,layer,16,fill);return alpha(out);};
 const reference=render({...l,finish:'none'}),bad=render(l,'#fff'),good=render(proxy,'#fff');assert.ok(error(good,reference)<.02);assert.ok(error(bad,reference)>error(good,reference)*5+.05);
}));

test('全套通道共用矩形坐标，毫米高度与两个解析物理坡度正确，源图层不变',async()=>canvasRun(async()=>{
 for(const axis of [0,1]){
  const c=createCanvas(1200,1200),g=c.getContext('2d'),gradient=g.createLinearGradient(0,0,axis===0?1200:0,axis===1?1200:0);gradient.addColorStop(0,'#000');gradient.addColorStop(1,'#fff');g.fillStyle=gradient;g.fillRect(0,0,1200,1200);const img=await loadImage(c.toBuffer('image/png'));
  const p=panel('a',0,0,12,12),layer={id:1,kind:'image',img,x:0,y:0,w:12,h:12,visible:true,panelId:'a',maskMode:'alpha',finish:'emboss',finishMaterial:{parameters:{embModel3d:'heightfield',embHeightSource3d:'luminance',embDepth:1.2,embEdgeWidth3d:.05,embPolish3d:0}}},input={...base,embOn:true,panels:[p],sbb:[0,0,12,12],layers:[layer]},plan=physicalTextureSize(input.sbb,3,4096,metric,floor),b=bakePhysicalAtlas(input,plan,bakeAtlas);
  for(const value of Object.values(b))if(value?.getContext)assert.deepEqual([value.width,value.height],[b.W,b.H]);
  assert.equal(b.normalData.length,b.W*b.H*4);assert.equal(b.coatData.length,b.W*b.H*4);assert.equal(b.relief.heights.length,b.W*b.H);
  const ix=Math.floor(b.W/2),iy=Math.floor(b.H/2),i=iy*b.W+ix,slopes=[];
  // 灰度源是8位阶梯；跨中部斜面平均差分，不能把恰好落在某一量化台阶的单像素当解析坡度。
  for(let n=Math.floor((axis?b.H:b.W)*.35);n<Math.floor((axis?b.H:b.W)*.65);n++){
   const j=axis?n*b.W+ix:iy*b.W+n,normal=Array.from(b.normalData.slice(j*4,j*4+3),v=>T.DataUtils.fromHalfFloat(v)*2-1);slopes.push(Math.abs(normal[axis]/normal[2]));
  }
  const slope=slopes.reduce((n,v)=>n+v,0)/slopes.length,expected=.1/metric[axis];
  assert.ok(Math.abs(slope-expected)<expected*.15,`${axis}: physical slope ${slope} expected ${expected}`);assert.ok(Math.abs(b.relief.heights[i]-.6)<.03);
  assert.ok(b.relief.diagnostics[0].warnings.some(w=>w.includes('不足 2 像素')));assert.ok(b.directionalSampling.intermediatePixels>b.directionalSampling.outputPixels);
  assert.equal(layer.w,12);assert.equal(layer.h,12);assert.equal(layer.img,img);assert.equal(layer._samplingSource,undefined);
 }
}));

test('分件读回保留工作网格覆盖和出图尺寸，未命中窗口不套用整版诊断',async()=>canvasRun(async()=>{
 const c=createCanvas(32,32),ctx=c.getContext('2d');ctx.fillStyle='#d4005a';ctx.fillRect(2,2,28,28);
 const img=await loadImage(c.toBuffer('image/png'));
 const layer={kind:'image',img,id:2,x:2,y:2,w:6,h:6,finish:'emboss',panelId:'a',
   finishMaterial:{parameters:{embModel3d:'heightfield',embDepth:.4,embEdgeWidth3d:.05}}};
 const input={...base,panels:[panel('a',0,0,12,12)],sbb:[0,0,12,12],layers:[
   layer,{...layer,id:3,x:51,scope:'sheet'},{...layer,id:4,finish:'foil'},{...layer,id:5,x:51,scope:'sheet',finish:'uv'}
 ]};
 const plan=physicalTextureSize(input.sbb,3,1024,metric,floor);
 const mesh={},detail={mesh,panelId:'a'};
 for(const maskMode of [undefined,'alpha']){
  const args={...input,layers:input.layers.map(l=>({...l,maskMode}))};
  const baked=bakePhysicalAtlas(args,plan,bakeAtlas);
  const engine={_lastBakeInput:args,partTextures:{byMesh:new Map([[mesh,{baked}]])}};
  const result=await withDetailAtlas(engine,detail,null,768,a=>a);
  assert.equal(result.source,'part');assert.equal(result.panelId,'a');
  assert.equal(result.width,baked.W);assert.equal(result.height,baked.H);
  const [hit,miss]=result.relief;
  assert.equal(hit.atlasPixels,result.directionalSampling.intermediatePixels);
  assert.ok(hit.intermediatePixelsPerMm>hit.pixelsPerMm);
  assert.ok(hit.warnings.some(w=>w.includes('不足 2 像素')));
  assert.equal(miss.nonzeroPixels,0);
  assert.deepEqual(miss.issues.map(w=>w.code),['FINISH_NO_SAMPLES']);
  assert.doesNotMatch(miss.warnings.join(),/线宽|未达 100%/);
  const issues=[...hit.issues,...result.warnings].filter(w=>w.code==='FINISH_LUMINANCE_ATTENUATION');
  assert.deepEqual(issues.map(w=>w.layerId),maskMode?[]:[2,4]);
 }
}));

test('矩形两轴改变即失效；异步旧请求不能覆盖，退出后恢复原UV并释放资源',async()=>canvasRun(async()=>{
 const p=panel('a',0,0,12,12),face=new T.MeshPhysicalMaterial(),root=new T.Group(),mesh=new T.Mesh(new T.PlaneGeometry(12,12),face);mesh.userData.sourcePanelId='a';root.add(mesh);
 const input={...base,panels:[p],layers:[],sbb:[0,0,12,12]},manager=new PartTextures({root,input,globalBounds:input.sbb,globalInner:[.001,.999],faceMaterial:face,yieldFrame:()=>Promise.resolve()}),uv=mesh.geometry.attributes.uv.array.slice(),positions=mesh.geometry.attributes.position.array.slice();
 try{
  const a=physicalTextureSize(input.sbb,3,1024,[.5,2],0),b=physicalTextureSize(input.sbb,3,1024,[2,.5],0);assert.equal(Math.max(a.w,a.h),Math.max(b.w,b.h));assert.notEqual(a.key,b.key);
  await manager.request(new Map([['a',a]]));const first=manager.entries.get('a').tex;let disposed=0;first.map.addEventListener('dispose',()=>disposed++);
  await manager.request(new Map([['a',b]]));assert.equal(disposed,1);assert.deepEqual([manager.entries.get('a').baked.W,manager.entries.get('a').baked.H],[b.w,b.h]);
  const bounds=manager.entries.get('a').baked.atlasSbb,local=mesh.geometry.attributes.uv.array;
  for(let i=0;i<uv.length;i+=2){assert.ok(Math.abs(bounds[0]+local[i]*(bounds[2]-bounds[0])-uv[i]*12)<1e-4);assert.ok(Math.abs(bounds[1]+(1-local[i+1])*(bounds[3]-bounds[1])-(1-uv[i+1])*12)<1e-4);}
  assert.deepEqual(mesh.geometry.attributes.position.array,positions);
  await manager.request(new Map());assert.deepEqual(mesh.geometry.attributes.uv.array,uv);assert.equal(mesh.material,face);
  let resume;manager.yieldFrame=()=>new Promise(r=>resume=r);const pending=manager.request(new Map([['a',a]]));manager.request(new Map());resume();await pending;assert.equal(manager.resources().length,0);
 }finally{manager.dispose();mesh.geometry.dispose();face.dispose();}
}));
