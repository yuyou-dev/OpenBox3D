import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {renderPattern} from '../server/creative/pattern.mjs';
import {bakeRelief} from '../src/materials/reliefBake.js';
import { reliefFromCoverage, normalsFromMillimeters } from '../src/materials/relief.js';

const sample = scale => {
  const width = 20 * scale, height = 12 * scale, mask = new Float32Array(width * height);
  for (let y = 2 * scale; y < 10 * scale; y++) for (let x = 3 * scale; x < 17 * scale; x++) mask[y * width + x] = 1;
  return { width, height, mask };
};
test('毫米压纹高度、空白零点、凹凸方向与平顶一致', () => {
  const { width, height, mask } = sample(8);
  const up = reliefFromCoverage(mask, width, height, 8, { depthMm: .3, edgeWidthMm: 1 });
  const down = reliefFromCoverage(mask, width, height, 8, { depthMm: .3, edgeWidthMm: 1, direction: 'down' });
  assert.equal(up[0], 0);
  assert.ok(Math.abs(up[6 * 8 * width + 10 * 8] - .3) < 1e-7);
  for (let i = 0; i < up.length; i++) assert.equal(up[i] + down[i], 0);
  assert.ok(reliefFromCoverage(new Float32Array(mask.length), width, height, 8, { depthMm: .3, edgeWidthMm: 1 }).every(v => v === 0));
});
test('提高采样分辨率不改变毫米高度；误差受半像素采样位置约束', () => {
  const fields = [8, 16].map(scale => { const s = sample(scale); return { ...s, scale, values: reliefFromCoverage(s.mask, s.width, s.height, scale, { depthMm: .4, edgeWidthMm: 1, profile: 'bevel' }) }; });
  const value = (s, mm) => s.values[6 * s.scale * s.width + mm * s.scale];
  for (const x of [3, 3.5, 4, 8]) assert.ok(Math.abs(value(fields[0], x) - value(fields[1], x)) <= .4 / 16 + 1e-6);
});
test('法线由毫米斜率推导，两个采样率的解析斜面法线一致', () => {
  const normals = [4, 8].map(scale => {
    const width = 10 * scale, height = 8 * scale, values = new Float32Array(width * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) values[y * width + x] = (x / scale) * .2;
    return [...normalsFromMillimeters(values, width, height, scale).slice((4 * scale * width + 5 * scale) * 4, (4 * scale * width + 5 * scale) * 4 + 4)];
  });
  assert.deepEqual(normals[0], normals[1]);
  assert.ok(normals[0][0] < 128); assert.equal(normals[0][1], 128); assert.ok(normals[0][2] > 250);
});

test('微距放大不把抗锯齿圆环变成锯齿压纹，保留原遮罩及凹凸轮廓',async t=>{
  const previous=globalThis.document;
  globalThis.document={createElement:()=>createCanvas(1,1)};
  t.after(()=>{globalThis.document=previous;});
  const radius=5.1,pen=.82,depth=.2,edge=.32;
  const pattern={w:12,h:12,dpi:460,version:1,paths:[{
    mode:'line',steps:880,width:pen,colors:['#ffffff'],vectors:[{rx:radius,ry:radius,frequency:1}]
  }]};
  const img=await loadImage(renderPattern(pattern));
  for(const [S,direction,sign] of [[40,'up',1],[48,'down',-1]]){
    const W=12*S;
    const layer={id:1,kind:'image',w:12,h:12,x:0,y:0,maskMode:'alpha',finish:'emboss',img,pattern,embDir:direction};
    const args={W,H:W,S,ox:0,oy:0,panels:[],paperCanvas:createCanvas(W,W),paperStrength:0,
      defaults:{embModel3d:'heightfield',embDepth:depth,embPolish3d:1,embEdgeWidth3d:edge}};
    const field=bakeRelief({...args,layers:[layer]});
    const original=bakeRelief({...args,layers:[{...layer,pattern:undefined}]});
    assert.deepEqual(field.polish,original.polish);
    let count=0,slope=0,error=0;
    for(let i=0;i<field.heights.length;i++){
      const x=(i%W+.5)/S-6,y=(Math.floor(i/W)+.5)/S-6,r=Math.hypot(x,y);
      const d=pen/2-Math.abs(r-radius);
      if(d<=0)continue;
      const z=field.heights,u=Math.min(1,d/edge);
      const dx=(z[i+1]-z[i-1])*S/2,dy=(z[i+W]-z[i-W])*S/2;
      slope+=((dx*y-dy*x)/r)**2;
      error+=(z[i]-sign*depth*u*u*(3-2*u))**2;
      count++;
    }
    assert.ok(Math.sqrt(slope/count)<.035,`${S} px/mm tangential slope ${Math.sqrt(slope/count)}`);
    assert.ok(Math.sqrt(error/count)<.003,`${S} px/mm height ${Math.sqrt(error/count)} mm`);
    assert.ok(Math.abs(field.amplitude-depth)<1e-6);
  }
});

test('整盒缩小灰度压纹时保持轮廓连续、灰阶、方向与覆盖',async t=>{
  const previous=globalThis.document;
  globalThis.document={createElement:()=>createCanvas(1,1)};
  t.after(()=>{globalThis.document=previous;});
  const S=8,W=24*S,radius=9;
  const pattern={w:24,h:24,dpi:500,version:1,paths:[{
    mode:'line',steps:950,width:2.3,colors:['#cccccc'],vectors:[{rx:radius,ry:radius,frequency:1}]
  }]};
  const img=await loadImage(renderPattern(pattern));
  const layer={id:1,kind:'image',w:24,h:24,x:0,y:0,maskMode:'alpha',finish:'emboss',img,pattern};
  const bake=(overrides)=>bakeRelief({W,H:W,S,ox:0,oy:0,panels:[],paperCanvas:createCanvas(W,W),paperStrength:0,
    defaults:{embModel3d:'heightfield',embDepth:.32,embEdgeWidth3d:.55,embHeightSource3d:'luminance',embPolish3d:1},
    layers:[{...layer,...overrides}]});
  const up=bake({}),down=bake({embDir:'down'}),raw=bake({pattern:undefined});
  assert.deepEqual(up.polish,raw.polish);
  assert.ok(Math.abs(up.amplitude-.32*.8)<.001);
  const slope=z=>{
    let sum=0,count=0;
    for(let i=0;i<z.length;i++){
      const x=(i%W+.5)/S-12,y=(Math.floor(i/W)+.5)/S-12,r=Math.hypot(x,y);
      if(Math.abs(r-radius)>1.2)continue;
      sum+=(((z[i+1]-z[i-1])*y-(z[i+W]-z[i-W])*x)*S/(2*r))**2;
      count++;
    }
    return Math.sqrt(sum/count);
  };
  for(let i=0;i<up.heights.length;i++)assert.equal(up.heights[i]+down.heights[i],0);
  assert.ok(slope(up.heights)<.025);
  assert.ok(slope(raw.heights)<.025);
  const translucent=bake({pattern:undefined,opacity:.4});
  assert.ok(translucent.amplitude<=.32*.4);
});

test('纸板顺应圆角：默认不改高度场，窄线尖脊变圆顶、高度如实下降且与采样率无关',async t=>{
  const previous=globalThis.document;
  globalThis.document={createElement:()=>createCanvas(1,1)};
  t.after(()=>{globalThis.document=previous;});
  const depth=.48,edge=.34,pen=.7;
  // 源图 64 px/mm，线宽 0.7 mm 横贯 12×6 mm 图层。
  const source=createCanvas(12*64,6*64),sg=source.getContext('2d');
  sg.fillStyle='#fff';sg.fillRect(0,(3-pen/2)*64,12*64,pen*64);
  const img=await loadImage(source.toBuffer('image/png'));
  const bake=(S,round,embDir)=>{
    const W=12*S,H=6*S;
    const layer={id:1,kind:'image',w:12,h:6,x:0,y:0,maskMode:'alpha',finish:'emboss',img,imgW:12*64,imgH:6*64,embDir,
      finishMaterial:{schemaVersion:1,parameters:round===undefined?{}:{embRound3d:round}}};
    const r=bakeRelief({layers:[layer],panels:[],W,H,S,ox:0,oy:0,paperCanvas:createCanvas(W,H),paperStrength:0,
      defaults:{embModel3d:'heightfield',embDepth:depth,embEdgeWidth3d:edge,embPolish3d:.46}});
    const column=[...Array(H)].map((_,y)=>r.heights[y*W+W/2]);
    const slopes=column.map((v,y)=>Math.atan(Math.abs((column[Math.min(H-1,y+1)]-column[Math.max(0,y-1)])*S/2))*180/Math.PI);
    const top=column.indexOf(Math.max(...column));
    return {r,W,column,slopes,top,peak:Math.max(...column)};
  };
  const plain=bake(16),zero=bake(16,0);
  assert.deepEqual(zero.r.heights,plain.r.heights);
  assert.deepEqual(zero.r.polish,plain.r.polish);
  const round=bake(16,.25),fine=bake(32,.25);
  // 尖脊两侧近 60°；圆角后最陡约 33°，顶点附近接近水平。
  assert.ok(Math.max(...plain.slopes)>55,`${Math.max(...plain.slopes)}°`);
  assert.ok(Math.max(...round.slopes)<40,`${Math.max(...round.slopes)}°`);
  assert.ok(round.slopes[round.top]<8,`${round.slopes[round.top]}°`);
  assert.ok(round.peak<plain.peak*.85&&round.peak>.2,`${round.peak}`);
  assert.ok(Math.abs(round.peak-fine.peak)<.02,`${round.peak} / ${fine.peak}`);
  // 击凹同一剖面取负。
  const down=bake(16,.25,'down');
  for(let i=0;i<down.r.heights.length;i++)assert.equal(down.r.heights[i]+round.r.heights[i],0);
  // 圆角裙边越过轮廓，但不改写轮廓外压光。
  const outside=Math.round((3-pen/2-.1)*16)*round.W+round.W/2;
  assert.ok(round.r.heights[outside]>0&&round.r.polish[outside]===0);
  const d=round.r.diagnostics[0];
  assert.equal(d.roundMm,.25);
  assert.equal(d.issues[0]?.code,'RELIEF_LOW_PEAK');
  assert.match(d.issues[0].message,/纸板顺应圆角/);
});
