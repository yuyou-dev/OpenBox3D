import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { renderPattern } from '../server/creative/pattern.mjs';
import { capabilities } from '../src/agent/capabilities.js';

test('数学图案可重现，毫米尺寸向上取整，路径外保持透明', async () => {
  const {example}=capabilities({domain:'pattern'});
  const bytes=renderPattern(example);
  assert.deepEqual(bytes,renderPattern(example));
  const info=await sharp(bytes).metadata();
  assert.equal(info.width,Math.ceil(60*450/25.4));
  assert.equal(info.height,info.width);
  assert.equal(info.hasAlpha,true);
});

test('点列、填色和线稿共用右下为正的毫米坐标，副本按序换色', async () => {
  const paths=[
    {mode:'fill',x:5,y:5,vectors:[{rx:3,ry:3,frequency:1}],colors:['#ff0000','#00ff00'],copies:2,stepX:10},
    {mode:'line',x:5,y:12,vectors:[],dx:10,steps:1,width:1,colors:['#0000ff']},
    {mode:'dots',x:5,y:16,vectors:[],dx:10,steps:2,width:1,colors:['#123456']}
  ];
  const bytes=renderPattern({w:20,h:20,dpi:254,paths});
  const {data,info}=await sharp(bytes).raw().toBuffer({resolveWithObject:true});
  const pixel=(x,y)=>{const i=(10*y*info.width+10*x)*4;return data.subarray(i,i+4).toString('hex');};
  assert.equal(pixel(5,5),'ff0000ff');
  assert.equal(pixel(15,5),'00ff00ff');
  assert.equal(pixel(10,12),'0000ffff');
  assert.equal(pixel(10,16),'123456ff');
  assert.equal(pixel(8,16),'00000000');
});

test('数学图案拒绝超限画幅、过量采样、负缩放和未声明字段', () => {
  const base={w:25,h:25}, path={colors:['#123456'],vectors:[]};
  assert.throws(()=>renderPattern({w:500,h:500,paths:[path]}),/像素/);
  assert.throws(()=>renderPattern({...base,paths:[{...path,copies:360}]}),/采样/);
  assert.throws(()=>renderPattern({...base,paths:[{...path,copies:2,scaleStep:-1}]}),/scaleStep/);
  assert.throws(()=>renderPattern({...base,paths:[{...path,formula:'script'}]}),/formula/);
});

test('同一条山脊按三个取样区间生成，拼合像素对应母版，区域填色与基线一致',async()=>{
  const strip=(w,domain)=>renderPattern({w,h:16,dpi:254,domain,phase:16,paths:[
    {mode:'area',baseY:12,x:0,y:6,vectors:[{rx:0,ry:2.1,frequency:2.5}],dx:w,steps:w*16,colors:['#426b55']}
  ]});
  const full=await sharp(strip(60,[0,1])).extractChannel(3).raw().toBuffer();
  let max=0,gap=0;
  for(let i=0;i<3;i++) {
    const data=await sharp(strip(20,[i/3,(i+1)/3])).extractChannel(3).raw().toBuffer();
    for(let x=0;x<200;x++) {
      let delta=0;
      for(let y=0;y<160;y++) delta+=Math.abs(data[y*200+x]-full[y*600+i*200+x]);
      max=Math.max(max,delta/255);
      if(x===0||x===199)gap=Math.max(gap,delta/255);
    }
  }
  assert.ok(max<.5 && gap<.5,`最大覆盖差 ${max} px，接缝 ${gap} px`);
});

test('种子控制可重现的撒点，版本、区间、填色基线有明确边界',()=>{
  const path={colors:['#415981'],x:10,y:10,mode:'dots',dx:.4,vectors:[],copies:20,steps:1,scatterMm:6};
  const recipe={version:1,w:20,h:20,paths:[path],seed:3914};
  assert.deepEqual(renderPattern(recipe),renderPattern(recipe));
  assert.notDeepEqual(renderPattern(recipe),renderPattern({...recipe,seed:1}));
  assert.throws(()=>renderPattern({...recipe,version:2}),/version/);
  assert.throws(()=>renderPattern({...recipe,domain:[1,1]}),/domain/);
  assert.throws(()=>renderPattern({...recipe,paths:[{...path,mode:'area'}]}),/baseY/);
});
