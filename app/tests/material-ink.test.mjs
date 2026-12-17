import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import { bakeAtlas, draftAtlas } from '../src/render3d/bake.js';
import { surfacePatch } from '../src/materials/catalog.js';

// Draw with the bundled fonts so text tests do not depend on system fonts.
const fontFile = createRequire(import.meta.url).resolve;
for (const [family, file] of [['Noto Sans SC','noto-sans-sc'],['Noto Serif SC','noto-serif-sc']])
  GlobalFonts.registerFromPath(fontFile(`@fontsource/${file}/files/${file}-latin-400-normal.woff2`), family);

const oldDocument = globalThis.document;
test.before(() => { globalThis.document = { createElement: () => createCanvas(1, 1) }; });
test.after(() => { globalThis.document = oldDocument; });
const shape = (finish, patch) => ({ kind:'shape', x:1, y:1, w:8, h:6, color:'#d4005a', finish, ...patch });
function input(layers, paperId='gold-card', optics='legacy', filmId='none') {
  return { layers, panels:[], sbb:[0,0,12,8], pixelsPerMm:4, paperId, filmId, grainStrength:0,
    iridescence:.3, holoStrength:.9, materialParameters:{ ...surfacePatch(paperId,filmId), paperOptics3d:optics, iridescence3d:.3 } };
}
const bytes = c => c.getContext('2d').getImageData(0,0,c.width,c.height).data;
const pixel = (b, key, x=4, y=4) => [...b[key].getContext('2d').getImageData((x-b.atlasSbb[0])*b.S,(y-b.atlasSbb[1])*b.S,1,1).data];

// c8e7b2c 的原始通道字节（含法线、清漆与工艺版），不依赖 PNG 编码、系统字体或浏览器。
test('非金属纸即使有局部箔或镭射膜，也逐像素保留原输出', () => {
  const layers = [shape('silver'), shape('none',{x:4,opacity:.5}), shape('uv',{y:3}), shape('print',{w:2})];
  for (const [paper, optics, film, expected] of [
    ['coated-white','legacy','none','3779139a075fc79d9b777c5bcc6f218866cabd834503af89060820f50e75725a'],
    ['white-card','fiber','none','92d553c11fdd0d34183618928daddb2b8fefad6d796e60bd232d7307b474b65a'],
    ['black-card','legacy','holo-film','a3c7f9d1681367e723bce209fbe91a63a3cd81ea9d2a9d0d148df341b73cf46e']
  ]) {
    const b = bakeAtlas(input(layers,paper,optics,film)), hash = createHash('sha256');
    for (const key of Object.keys(b).sort()) {
      const v = b[key];
      if (v?.getContext) hash.update(key).update(bytes(v));
      if (ArrayBuffer.isView(v)) hash.update(key).update(v);
    }
    assert.equal(hash.digest('hex'), expected, paper);
  }
});

const near = (actual, expected, what) => assert.ok(Math.abs(actual-expected) <= 1.1, `${what} ${actual} / ${expected}`);

test('金、银、旧银与镭射卡，墨色与材质使用同一次透明度，后续覆膜仍生效', () => {
  for (const paper of ['gold-card','silver-card','metal-silver-card','holo-card']) {
    for (const optics of ['legacy','fiber']) {
      const bake = layers => bakeAtlas(input(layers,paper,optics));
      const full = bake([shape('print')]), bare = bake([]), half = shape('none',{opacity:.5});
      assert.deepEqual(pixel(full,'colorC'), [212,0,90,255]);
      assert.equal(pixel(full,'metalC')[2], 0);
      assert.equal(pixel(full,'metalC')[0], 0);
      assert.equal(pixel(full,'roughC')[1], 122);
      for (const [layers,alpha] of [[[half],.5],[[half,half],.75]]) {
        const b = bake(layers);
        for (const key of ['metalC','roughC','colorC']) {
          const base = pixel(bare,key), solid = pixel(full,key);
          pixel(b,key).forEach((v,i) => near(v, base[i]*(1-alpha)+solid[i]*alpha, paper+optics+key+i));
        }
      }
    }
  }
  for (const film of ['gloss','holo-film','soft']) {
    const args = input([shape('none')],'gold-card','fiber',film);
    const b = bakeAtlas(args), noInk = bakeAtlas({...args,layers:[]});
    assert.equal(pixel(b,'roughC')[1], Math.round(.48*args.materialParameters.filmRoughnessFactor3d*255));
    for (const key of ['ccC','ccRC']) assert.deepEqual(bytes(b[key]),bytes(noInk[key]));
    if (film==='holo-film') assert.deepEqual(pixel(b,'metalC').slice(0,2),pixel(noInk,'metalC').slice(0,2));
  }
});

test('彩稿用真实图片、排版、字形和透明填色的 alpha，包含裁片、面裁切、旋转与缩放', async () => {
  const c = createCanvas(20,12), g = c.getContext('2d');
  for (const [i,color] of ['#000','#fff','#d4005a','rgba(0,0,0,.5)'].entries()) {
    g.fillStyle = color;
    g.fillRect(i*4,0,4,12);
  }
  const img = await loadImage(c.toBuffer('image/png'));
  const pts = [[2,0],[10,0],[8,6],[2,6]];
  const {drawLayer} = await import('../src/design/layers.js');
  for (const paper of ['silver-card','holo-card']) {
    for (const kind of ['image','layout','text','shape']) {
      const layer = shape(kind==='image'?'none':'print',{kind, rot:13, opacity:.68, panelId:'face', maskMode:'inverse-luminance-alpha',
        ...(kind==='text'?{content:'AA',size:5,x:6,y:6,scaleX:1.3}:kind==='shape'?{color:'rgba(0,0,0,.45)'}:{img,crop:[.15,0,.85,1]})});
      const args = {...input([layer],paper), panels:[{panelId:'face',pts}]};
      const b = bakeAtlas(args), blank = bakeAtlas({...args,layers:[]});
      const ref = createCanvas(b.W,b.H), ctx = ref.getContext('2d');
      ctx.translate(-b.atlasSbb[0]*b.S,-b.atlasSbb[1]*b.S);
      drawLayer(ctx,{...layer,finish:'none'},b.S,undefined,pts);
      const rgba = bytes(ref), metal = bytes(b.metalC), rough = bytes(b.roughC);
      const m = pixel(blank,'metalC')[2], r = pixel(blank,'roughC')[1];
      let soft = 0;
      for(let i=0;i<rgba.length;i+=4) {
        const a = rgba[i+3]/255;
        near(metal[i+2],m*(1-a),paper+kind+' metal '+i);
        near(rough[i+1],r*(1-a)+122*a,paper+kind+' rough '+i);
        if (a>0 && a<.6) soft++;
      }
      assert.ok(soft>0,kind);
    }
  }
});

test('彩墨与局部或全局箔、亮面按层序叠放，UV 独立，箔微纹不穿过遮盖墨', () => {
  for (const optics of ['legacy','fiber']) for (const local of [false,true]) {
    const bake = layers => bakeAtlas(input(layers,'gold-card',optics));
    const ink = shape('none'), uv = shape('uv');
    for (const finish of ['foil','silver','holo','gloss']) {
      const effect = shape(finish,local?{finishMaterial:{parameters:{}}}:{});
      const top = bake([ink,effect,uv]), under = bake([effect,ink,uv]), alone = bake([ink,uv]), ref = bake([effect,uv]);
      const keys = ['roughC','normalFull','ccC','ccRC','metalC','colorC'];
      for(const key of keys){
        if(finish!=='gloss' || !['metalC','colorC'].includes(key)) assert.deepEqual(pixel(top,key),pixel(ref,key),optics+finish+key);
        // 旧相对粗糙图另用 B 保留纸面贡献，实墨的 G 是绝对值。
        if (key==='roughC') assert.equal(pixel(under,key)[1],122);
        else assert.deepEqual(pixel(under,key),pixel(alone,key),optics+finish+key);
      }
      if(optics==='fiber') assert.deepEqual(under.normalData,alone.normalData);
      assert.equal(pixel(top,'ccC')[0],255);
      if(finish!=='gloss') assert.ok(pixel(top,'metalC')[2]>200);
    }
  }
});

test('金属纸无墨处保留纸面、旧全局工艺叠放与半透明取整，制造遮罩不变', () => {
  const effects = ['gloss','holo','silver','foil','uv'].map((finish,i)=>shape(finish,{x:5+i*.5,opacity:.5}));
  for(const optics of ['legacy','fiber']) for(const paper of ['silver-card','holo-card']) for(const stack of [effects,effects.filter(l=>l.finish!=='holo')]) {
    const base = bakeAtlas(input(stack,paper,optics));
    const added = bakeAtlas(input([shape('none',{w:2}),...stack],paper,optics));
    for(const key of Object.keys(base)) {
      const channel=base[key];
      if (!channel?.getContext) continue;
      const outside = canvas => {
        const x = key.startsWith('mask') ? 0 : 6*base.S;
        return canvas.getContext('2d').getImageData(x,0,base.W-x,base.H).data;
      };
      assert.deepEqual(outside(added[key]),outside(channel),key);
    }
  }
});

test('整版、分件、非等距物理图集、纤维草图和后台计算都保留真实墨面', async () => {
  const { partBakeInput } = await import('../src/render3d/partTextures.js');
  const { bakePhysicalAtlas, physicalTextureSize } = await import('../src/render3d/physicalAtlas.js');
  const { computePaperOptics } = await import('../src/render3d/computePaperOptics.js');
  const panel = {panelId:'front',pts:[[0,0],[12,0],[12,8],[0,8]]};
  const args = {...input([shape('none',{panelId:'front'})],'gold-card','fiber'), panels:[panel], grainStrength:.6};
  const part = partBakeInput(args,panel,512);
  const plan = physicalTextureSize(part.sbb,2,512,[.75,1.5]);
  let seen;
  const background = await bakeAtlas(args,{computeOptics:async data=>{
    assert.equal(data.uniformRoughness,null);
    seen = data.rough[(24*data.W+24)*4];
    return computePaperOptics(data);
  }});
  assert.equal(seen,122);
  const sheet = bakeAtlas(args);
  assert.deepEqual(bytes(background.roughC),bytes(sheet.roughC));
  for (const b of [sheet, background, draftAtlas(args), bakeAtlas(part), bakePhysicalAtlas(part,plan,bakeAtlas)]) {
    const [sx,sy] = b.directionalSampling?.designPixelsPerMm || [b.S,b.S];
    const read = key => b[key].getContext('2d').getImageData((4-b.atlasSbb[0])*sx,(4-b.atlasSbb[1])*sy,1,1).data;
    assert.equal(read('metalC')[2],0);
    assert.ok(read('roughC')[1]>=122);
    assert.deepEqual([...read('colorC')],[212,0,90,255]);
    assert.equal(b.ink,null);
  }
});

test('金属纸从空稿到增、移、改透明度、删层都不能走仅刷新底色的快路', async () => {
  const { BoxEngine } = await import('../src/render3d/engine.js');
  const { repaintInk } = await import('../src/render3d/bake.js');
  const engine = Object.assign(Object.create(BoxEngine.prototype),{_surfaceKey:'a'});
  for (const paper of ['gold-card','holo-card']) {
    engine.baked = bakeAtlas(input([],paper));
    for (const layers of [[shape('none')],[shape('none',{x:5,opacity:.4})],[]]) {
      assert.ok(!engine.canUpdateInk({interactive:true,surfaceKey:'a',layers}));
      const o = input(layers,paper), fresh = bakeAtlas(o);
      engine.baked = repaintInk(engine.baked,o);
      for (const key of ['metalC','roughC','colorC']) assert.deepEqual(bytes(engine.baked[key]),bytes(fresh[key]));
    }
  }
});

test('金属纸按实际快照判定，Agent 与交付各提示一次且不改工程', async () => {
  const { createDesign, inspectProject } = await import('../src/agent/design.js');
  const { inspectMaterialProject } = await import('../server/materials/inspect.mjs');
  const { inspectAtlas } = await import('../src/materials/inspectionMacro.js');
  const { inspectMaterials } = await import('../src/materials/library.js');
  const { deliveryReportOf } = await import('../src/export/deliveryReport.js');
  const { projectStateOf } = await import('../src/projects/projects.js');
  const issues = list => list.filter(w=>w.code==='METALLIC_PAPER_INK_UNDERLAY');
  const project = createDesign({name:'白墨预览',tpl:'ste',layers:['none','none','foil'].map((finish,i)=>shape(finish,{x:50+i*4,y:20}))});
  assert.deepEqual(issues(inspectProject(project).materials.report.warnings),[]);
  Object.assign(project.appearance.material,surfacePatch('gold-card','none'));
  const before = structuredClone(project);
  const report = deliveryReportOf(await projectStateOf(project));
  const agent = await inspectMaterialProject({read:async()=>({project,revision:'b'})},{id:project.meta.id});
  const args = input(project.design.layers);
  const warning = issues(inspectProject(project).materials.report.warnings);
  assert.equal(warning.length,1);
  assert.equal(warning[0].severity,'warning');
  assert.match(warning[0].message,/白墨打底.*白墨底版.*印厂确认/);
  for(const list of [inspectProject(project).materials.report.warnings,agent.materials.report.warnings,
      report.materials.warnings,inspectAtlas(bakeAtlas(args),args).warnings]) assert.deepEqual(issues(list),warning);
  assert.equal(report.exportAllowed,true);
  assert.equal(agent.materials.report.exportAllowed,true);
  assert.deepEqual(before,project);
  const check = (layers,paper3d,metalBase) => {
    const materialSources = {composite:{id:'custom',revision:1,snapshot:{paper3d},renderProfile:{paper:{id:paper3d,metalBase,color:'#fff',grain:'fine',grainStrength:0,grainMm:7}}}};
    const b = bakeAtlas({...input(layers,paper3d),materialSources});
    return [issues(inspectMaterials({paper3d,materialSources,layers}).report.warnings).length, pixel(b,'metalC')[2],pixel(b,'roughC')[1]];
  };
  assert.deepEqual(check([shape('print')],'coated-white',.1),[1,0,122]);
  assert.deepEqual(check([shape('none')],'gold-card',0),[0,0,255]);
  assert.deepEqual(check([shape('none',{visible:false}),shape('print',{opacity:0}),shape('foil')],'gold-card',.9).slice(0,2),[0,255]);
});

test('旧全局贴图保留纸面乘数，旧图集空白字节与原着色路径不变，墨面只乘一次膜系数', async () => {
  const { MeshPhysicalMaterial, ShaderLib } = await import('three');
  const { applyFaceMaterial, makeAtlasTextures, disposeTextures } = await import('../src/render3d/materials.js');
  const face = new MeshPhysicalMaterial();
  const keys = [];
  for (const layers of [[],[shape('none',{opacity:.5}),shape('none',{x:6,w:3})]]) {
    const args = input(layers,'gold-card','legacy','gloss');
    args.materialParameters.foilMetalness3d = .72;
    const b = bakeAtlas(args), tex = makeAtlasTextures(b);
    try {
      assert.equal(b.localMaterials,false);
      assert.deepEqual(pixel(b,'roughC',10),[255,255,255,255]);
      assert.deepEqual(pixel(b,'metalC',10),[69,255,230,255]);
      applyFaceMaterial(face,{paperId:'gold-card',filmId:'gloss',foilMetalness:.72},tex,{check:'art',localMaterials:b.localMaterials});
      keys.push(face.customProgramCacheKey());
      const shader = {fragmentShader:ShaderLib.physical.fragmentShader};
      face.onBeforeCompile(shader);
      assert.equal(face.metalness,.72);
      assert.equal(face.roughness,.3*.42);
      if (layers.length) {
        assert.match(shader.fragmentShader,/roughness \* texelRoughness\.b \+ \(texelRoughness\.g - texelRoughness\.b\)/);
        for(const [x,a] of [[4,.5],[7,1],[10,0]]){
          const [,g,blue] = pixel(b,'roughC',x);
          near(face.roughness*blue+(g-blue),255*(.3*(1-a)+.48*a)*.42,'effective roughness');
          near(pixel(b,'metalC',x)[2]*face.metalness,230*.72*(1-a),'effective metalness');
        }
      } else assert.ok(shader.fragmentShader.includes('#include <roughnessmap_fragment>'));
    } finally { disposeTextures(tex); }
  }
  assert.notEqual(...keys);
  face.dispose();
});

test('旧全局工艺与多段墨迹交错时，半透墨只混合一次，后续箔的颜色和覆盖仍正确', () => {
  const ink = shape('print',{opacity:.5,w:5});
  const foil = shape('foil',{x:3,w:9});
  const solid = shape('none',{x:4,w:2});
  for (const optics of ['legacy','fiber']) {
    const bake = layers => bakeAtlas({...input(layers,'silver-card',optics),foilColor:'#ab732b',foilRoughness:.32});
    const b = bake([ink,foil,solid]), base = bake([foil]), alone = bake([ink,solid]);
    for (const key of ['colorC','metalC','roughC']) {
      assert.deepEqual(pixel(b,key,2),pixel(alone,key,2),optics+key+' half');
      assert.deepEqual(pixel(b,key,3.5),pixel(base,key,3.5),optics+key+' top foil');
      assert.deepEqual(pixel(b,key,5),pixel(alone,key,5),optics+key+' top ink');
      assert.deepEqual(pixel(b,key,10),pixel(base,key,10),optics+key+' no ink');
    }
    assert.deepEqual(bytes(b.maskFoil),bytes(base.maskFoil));
  }
});
