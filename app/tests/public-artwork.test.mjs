import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, Image } from '@napi-rs/canvas';
import {
  artworkPlacement, artworkThumbnail, autoTrimBorder, checkArtworkFile, checkArtworkSize, cleanTarget,
  contextPrompt, dataUrlToImage, detectFrame, extractSemanticMaskCandidates, grayCoverage,
  mainPanelBox, nearestAspect, readArtworkFile, readingBox, sameArtworkContext,
  semanticAlphaMaskPrompt, semanticDirectMaskPrompt, semanticIsolatePrompt, semanticReviewCandidate
} from '../src/design/ai.js';
import { imageReferences, referencePrompt } from '../src/design/references.js';

const canvas = (background, paint, width=128, height=96) => {
  const c=createCanvas(width,height), ctx=c.getContext('2d');
  if (background) { ctx.fillStyle=background; ctx.fillRect(0,0,width,height); }
  paint?.(ctx);
  return c;
};
const file = (c,type='image/png') => new File([c.toBuffer(type)],'artwork',{type});
const sample = (img,x,y) => {
  const ctx=createCanvas(img.naturalWidth,img.naturalHeight).getContext('2d');
  ctx.drawImage(img,0,0);
  return [...ctx.getImageData(x,y,1,1).data];
};
const sourceImage = {naturalWidth:128,naturalHeight:96};

// No browser, account or service. Exercise the actual pixel code with synthetic
// in-memory PNG/JPEG/WebP inputs and a minimal adapter for its browser APIs.
function pixels(t) {
  const prior={document:globalThis.document,Image:globalThis.Image,FileReader:globalThis.FileReader};
  t.after(()=>{
    for (const [key,value] of Object.entries(prior)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key]=value;
    }
  });
  globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return createCanvas(1,1);}};
  globalThis.Image=Image;
  globalThis.FileReader=class {
    async readAsDataURL(blob) {
      this.result='data:'+blob.type+';base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');
      this.onload();
    }
  };
}

test('the real hero panel determines reading direction, cover and safe-area placement',()=>{
  const hero={role:'hero',surface:'outside',up:'right',panelId:'side',heroBox:[10,20,30,80]};
  const box=mainPanelBox({panels:[hero]});
  assert.deepEqual(box,hero.heroBox);
  assert.deepEqual(readingBox(box,hero.up),[-10,40,50,60]);
  assert.equal(nearestAspect(80,120),'2:3');
  assert.match(contextPrompt('直插','白卡',[0,0,80,120]),/80×120mm/);
  const panel={...hero,box,safeBox:[13,23,27,77]};
  const art={naturalWidth:500,naturalHeight:500};
  assert.deepEqual(artworkPlacement(panel,art),{panelId:'side',x:-10,y:20,w:60,h:60,rot:90});
  assert.deepEqual(artworkPlacement(panel,art,'contain'),{panelId:'side',x:13,y:43,w:14,h:14,rot:90});
});

test('a pending file or mask cannot follow a reused layer ID, changed content or a new project',()=>{
  const source={id:1,imgSrc:'same bytes'};
  const context={projectId:'a',key:'original',source};
  const state={projectId:'a',layers:[source]};
  assert.ok(sameArtworkContext(context,state,'original'));
  assert.ok(!sameArtworkContext(context,state,'edit'));
  assert.ok(!sameArtworkContext(context,{...state,projectId:'b'},'original'));
  assert.ok(!sameArtworkContext(context,{...state,layers:[{...source}]},'original'));
  assert.ok(!sameArtworkContext(context,{...state,layers:[]},'original'));
});

test('prompt helpers preserve target exclusions and keep the original image bytes off the clipboard',()=>{
  const target=cleanTarget('提取流水，排除文字，生成烫金图层');
  assert.equal(target,'流水，排除文字');
  for (const prompt of [semanticAlphaMaskPrompt,semanticIsolatePrompt,semanticDirectMaskPrompt]) {
    assert.ok(prompt(target).includes(target));
  }
  const source=canvas('#998866').toDataURL('image/png');
  const a={id:'a',role:'target',source}, b={id:'b',role:'brand',source,purpose:'保留标志比例'};
  assert.equal(referencePrompt([a,b]),'参考图 1 · 编辑主图\n参考图 2 · 品牌 · 保留标志比例');
  assert.throws(()=>imageReferences({images:[a,a]}),/重复/);
  assert.throws(()=>imageReferences({images:[b,a]}),/主图/);
  assert.throws(()=>imageReferences({images:[a,{...b,pixels:33_000_000}]}),/3200 万/);
  assert.throws(()=>imageReferences({images:[{...a,bytes:12*1024*1024},{...b,bytes:12*1024*1024},{...b,id:'c',bytes:1}]}),/24 MB/);
  assert.throws(()=>imageReferences({images:Array(5).fill(a)}),/1–4/);
});

test('file chooser accepts local raster bytes and rejects links or mislabeled/oversize images',async t=>{
  for (const source of ['//example.invalid/image','data:image/svg+xml;base64,PHN2Zz4=','file:///image.png']) {
    await assert.rejects(dataUrlToImage(source),/本机图片/);
    assert.throws(()=>imageReferences({image:source}),/本机参考图片/);
  }
  pixels(t);
  const picture=canvas('#fff');
  for (const mime of ['image/png','image/jpeg','image/webp']) {
    const {img}=await readArtworkFile(file(picture,mime));
    assert.deepEqual([img.naturalWidth,img.naturalHeight],[128,96]);
  }
  const original=await readArtworkFile(file(picture));
  const thumb=await dataUrlToImage(artworkThumbnail(original.img,64));
  assert.deepEqual([thumb.naturalWidth,thumb.naturalHeight],[64,48]);
  await assert.rejects(readArtworkFile(new File(['<svg/>'],'photo.png',{type:'image/png'})),/格式/);
  await assert.rejects(readArtworkFile({size:12*1024*1024+1}),/12 MB/);
  assert.throws(()=>checkArtworkSize(4000,4001),/1600 万/);
  const huge=picture.toBuffer('image/png');
  huge.writeUInt32BE(1000000,16);
  assert.throws(()=>checkArtworkFile('image/png',huge),/1600 万/);
  const animated=picture.toBuffer('image/png');
  animated.write('acTL',animated.indexOf('IDAT'));
  assert.throws(()=>checkArtworkFile('image/png',animated),/静态/);
});

test('frame detection leaves solid artwork alone and reports the exact optional crop',async t=>{
  pixels(t);
  const solid=await readArtworkFile(file(canvas('#191919')));
  assert.equal(detectFrame(solid.img),null);
  const framed=await readArtworkFile(file(canvas('#191919',ctx=>{
    ctx.fillStyle='#fff';ctx.fillRect(8,8,112,80);
  })));
  const trim=autoTrimBorder(framed.img);
  assert.deepEqual(trim.box,[8,8,8,8]);
  const image=await dataUrlToImage(trim.dataUrl);
  assert.deepEqual([image.naturalWidth,image.naturalHeight],[112,80]);
  assert.deepEqual([framed.img.naturalWidth,framed.img.naturalHeight],[128,96]);
});

test('semantic quality gates keep rejected candidates and explain bad registration, colour, empty and inverted masks',async t=>{
  pixels(t);
  const block=colour=>file(canvas('#000',ctx=>{ctx.fillStyle=colour;ctx.fillRect(32,24,64,48);}));
  const aligned=block('#fff');
  const run=(...files)=>extractSemanticMaskCandidates({sourceImage,files,target:'水纹'});
  const result=await run(aligned,aligned);
  assert.equal(result.confidence,'high');
  assert.equal(result.agreement,1);
  assert.equal(semanticReviewCandidate(result,0).stats.coverage,.25);
  for (const [bad,reason] of [[block('#0ff'),/彩色/],[file(canvas('#000')),/为空/],
    [file(canvas('#fff')),/整张/],[file(canvas('#000',null,130)),/套准/]]) {
    const review=await run(bad,aligned);
    assert.equal(review.candidates.length,2);
    assert.ok(semanticReviewCandidate(review,0).valid);
    const rejected=semanticReviewCandidate(review,1);
    assert.ok(!rejected.valid && rejected.rawUrl);
    assert.match(rejected.reasons.join(' '),reason);
  }
  await assert.rejects(run(aligned,aligned,aligned),/两张/);
});

test('soft grey, true alpha and white-background foil inputs keep their separate coverage semantics',async t=>{
  pixels(t);
  const inspect=async (mode,c,target='')=>{
    const result=await extractSemanticMaskCandidates({sourceImage,files:[file(c)],mode,target,finish:'foil'});
    const [candidate]=result.candidates;
    assert.ok(candidate.valid,candidate.reasons.join(' '));
    return candidate.maskImg;
  };
  const grey=await inspect('gray',canvas('#000',ctx=>{
    ctx.fillStyle='#808080';ctx.fillRect(10,20,40,40);
    ctx.fillStyle='#fff';ctx.fillRect(60,20,40,40);
  }));
  assert.deepEqual(sample(grey,20,25),[128,128,128,255]);
  const alpha=await inspect('alpha',canvas(null,ctx=>{ctx.fillStyle='#990000';ctx.fillRect(32,24,64,48);}));
  assert.equal(grayCoverage(alpha),.25);
  const cutout=canvas('#fff',ctx=>{
    ctx.fillStyle='#ffbb22';ctx.fillRect(10,20,40,40);
    ctx.fillStyle='#003388';ctx.fillRect(60,20,40,40);
  });
  const gold=await inspect('isolated',cutout);
  assert.equal(sample(gold,20,25)[0],255);
  assert.equal(sample(gold,70,25)[0],0);
  const targeted=await inspect('isolated',cutout,'蓝色水纹与金色标题');
  assert.equal(sample(targeted,70,25)[0],255);
});

test('a low-strength grey or alpha region keeps its exact intensity and still counts as coverage',async t=>{
  pixels(t);
  for (const mode of ['gray','alpha']) {
    const c=canvas(mode==='gray'?'#000':null,ctx=>{
      ctx.fillStyle=mode==='gray'?'#404040':'#ff994440';
      ctx.fillRect(32,24,64,48);
    });
    const result=await extractSemanticMaskCandidates({sourceImage,files:[file(c),file(c)],mode});
    assert.equal(result.agreement,1);
    assert.ok(result.candidates[0].valid);
    assert.equal(result.candidates[0].stats.coverage,.25);
    assert.deepEqual(sample(result.candidates[0].maskImg,48,40),[64,64,64,255]);
  }
});

test('the local picker reuses the shared algorithms and only accepts explicit mask types', async () => {
  const api = await import('../src/design/ai.js');
  const art = await import('../src/design/artwork.js');
  const masks = await import('../src/design/semanticMask.js');
  for (const [name, fn] of Object.entries(art)) assert.equal(api[name], fn, name);
  for (const name of ['craftGray','normalizeSemanticMask','semanticMaskQuality','semanticReviewCandidates'])
    assert.equal(api[name], masks[name], name);
  await assert.rejects(extractSemanticMaskCandidates({ sourceImage, files: [{}], mode: 'auto' }), /蒙版类型/);
});

test('a language link opens the requested edition and both design briefs are independent of the release', async () => {
  const {initialLanguage, product} = await import('../src/config/product.js');
  const {setLanguage} = await import('../src/ui/language.js');
  assert.equal(initialLanguage('en','zh','zh-CN'),'en');
  assert.equal(initialLanguage('zh','en','en-US'),'zh');
  assert.equal(initialLanguage(null,'zh','en-US'),'zh');
  assert.equal(initialLanguage('other',null,'en-GB'),'en');
  assert.equal(initialLanguage(null,null,'zh-TW'),'zh');
  const zh = product.designBrief();
  assert.ok(!zh.includes(product.version) && zh.includes('UMBRA') && zh.includes('烫金'));
  try {
    setLanguage('en');
    const brief = product.designBrief();
    assert.ok(!brief.includes(product.version) && brief.includes('UMBRA') && brief.includes('gold foil'));
    assert.doesNotMatch(brief,/data:|https?:|file:|\/home\//);
    assert.match(product.briefNote,/agent/);
    const target = {id:'main',role:'target',source:'data:image/png;base64,AAAA',purpose:'春涧'};
    const english = referencePrompt([target],'en');
    assert.equal(english,'Reference 1 · Main image · 春涧');
    assert.doesNotMatch(english,/data:|base64/);
  } finally { setLanguage('zh'); }
  assert.equal(product.designBrief(),zh);
});

test('the featured projects open with embedded masks and editable relief plates', async () => {
  const {readFileSync} = await import('node:fs');
  const {assertProject} = await import('../src/projects/validate.js');
  const read = file => JSON.parse(readFileSync(new URL('../../examples/'+file,import.meta.url),'utf8'));
  for (const [id,tpl,foil] of [['umbra','ste','foil'],['flux','drawer','silver'],['nova','lidbase','holo']]) {
    const project = read(id+'.boxproj');
    assertProject(project,'openbox3d-'+id);
    assert.equal(project.box.tpl,tpl);
    const recipe = read('recipes/'+id+'.json');
    assert.equal(recipe.tpl,tpl);
    const layers = project.design.layers;
    assert.equal(layers.filter(layer=>!layer.finishLink).length,recipe.layers.length);
    assert.ok(layers.some(layer=>layer.finishLink && layer.finish==='emboss'),id);
    assert.ok(layers.some(layer=>layer.finish===foil),id);
    for (const dir of ['up','down']) {
      assert.ok(layers.some(layer=>layer.finish==='emboss' && layer.embDir===dir),id);
    }
    const masks = layers.filter(layer=>layer.kind==='image');
    assert.ok(masks.length && masks.every(layer=>layer.imgSrc.startsWith('data:image/png;base64,')),id);
  }
});
