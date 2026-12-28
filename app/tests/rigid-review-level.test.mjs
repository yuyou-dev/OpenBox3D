import test from 'node:test';
import assert from 'node:assert/strict';
import {OBB} from 'three/addons/math/OBB.js';
import {catalog,createDesign,editDesign,inspectProject} from '../src/agent/design.js';
import {makeProject,projectFieldsOf} from '../src/projects/projects.js';
import {rigidBlankSVG,rigidProductionManifest} from '../src/export/rigidProduction.js';
import {exportPDF} from '../src/export/pdf.js';
import {exportSeparations} from '../src/export/separations.js';
import {paperTargets} from '../src/design/rigidPaper.js';
import {rigidManufacturingView} from '../src/dieline/rigidProduction.js';
import * as T from 'three';
import {geomOf} from '../src/dieline/geom.js';
import {Folder,makePieces} from '../src/render3d/fold.js';
import {initialBox,changeTemplate} from '../src/dieline/templateChange.js';
import {addRigidProof} from '../src/design/rigidProof.js';
function fixture(params={},dims={},t=2){
 const tpl='rigid-lid-base',base=initialBox(tpl);
 const s={...base,parameterValues:{...base.parameterValues,...params},...dims};
 const g=geomOf(s,t),pieces=makePieces(tpl,s.L,s.W,s.H,t,s.glue,s.parameterValues,g);
 const folder=new Folder(T,g.sbb), face=new T.MeshPhysicalMaterial(),core=new T.MeshStandardMaterial();
 folder._dims={...s,t};
 const root=folder.build(pieces,t,face,core);
 function pose(k,open=0){pieces[1].lidOpen=open;folder.applyFold(pieces,k);root.updateMatrixWorld(true)}
 const boards=new Map(),accessories=new Map(),all=[];
 root.traverse(o=>{if(o.isMesh){all.push(o);if(o.userData.panel?.panelId)boards.set(o.userData.panel.panelId,o);else if(o.userData.accessory)accessories.set(o.userData.sourcePanelId,o)}});
 const dispose=()=>{all.forEach(o=>o.geometry.dispose());core.dispose();face.dispose()};
 pose(100);
 return {s,t,g,folder,root,face,core,pieces,boards,accessories,pose,dispose};
}
const xyz=v=>v.toArray().map(n=>+n.toFixed(3));
const limits=m=>{const b=new T.Box3().setFromObject(m,true);return [...xyz(b.min),...xyz(b.max)]};
const tpl='rigid-lid-base';
const accessoriesOn={lidLiner:1,baseLiner:1,rigidInsert:1};
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' ≠ '+b);
const design=(box={})=>createDesign({name:'L1 test',tpl,box});

// Independent published dimensions, not snapshots. Sources and scope are
// documented alongside the offline vector comparison in check-rlb-reference.py.
test('Selwera · five separate butt-jointed greyboards at 2.5 mm',()=>{
  const s=design({L:300,W:215,H:65,matId:'grey25'}).box;
  const g=geomOf(s,2.5);
  const base=g.rigidProduction.boards.filter(p=>p.id.startsWith('base-'));
  assert.deepEqual(base.map(p=>[p.w,p.h]),[[305,220],[305,65],[305,65],[215,65],[215,65]]);
  assert.equal(base.reduce((a,p)=>a+p.w*p.h,0),134700);
});

test('Heyi / 1Packify 200 × 150 × 80 + 35 mm, 2 mm board, 3 mm total fit',()=>{
  const s=design().box,g=geomOf(s,2),p=g.rigidProduction;
  assert.deepEqual([s.L,s.W,s.H,s.glue,s.bleed,s.matId],[200,150,80,35,3,'grey20']);
  assert.deepEqual(p.parts.map(q=>[q.id,...q.netEnvelopeMm,q.w,q.h]),[
    ['lid-wrap',285,235,321,271],['base-wrap',368,318,404,354]]);
  assert.deepEqual(p.boards.map(b=>[b.w,b.h]),[
    [204,154],[204,80],[204,80],[150,80],[150,80],
    [211,161],[211,35],[211,35],[157,35],[157,35]]);
  assert.deepEqual(p.fit.lidInsideMm,[207,157,35]);
  assert.deepEqual(p.fit.baseOutsideMm,[204,154,82]);
  assert.equal(p.fit.perSideGapMm,1.5);
  assert.equal(p.fit.exposedWallMm,47);
  assert.equal(p.fit.stackMeasured,false);
  const paper=rigidManufacturingView(g,'paper');
  assert.equal(paper.panels.length,2);
  assert.equal(paper.creaseN,0);
  for(const part of p.parts){
    assert.deepEqual([part.outline.length,part.guides.length,part.tabs.length,part.rims.length],[36,16,4,4]);
    const svg=rigidBlankSVG(part);
    assert.match(svg,/DRAFT_UNVERIFIED/);
    assert.match(svg,/NOT FOR PRODUCTION/);
    assert.equal(svg.match(/<polygon/g).length,1);
    assert.equal(svg.match(/<path d="([^"]+)/)[1].split('M').length-1,16);
  }
});

test('TruePack Global · four inside sizes in inches · full telescope, 2 mm board',()=>{
  for(const [l,w,h,bw,bh,lw,lh] of [
    [6,6,3,348.8,348.8,358.4,358.4],[8,6,3,399.6,348.8,409.2,358.4],
    [10,8,4,501.2,450.4,510.8,460],[12,10,4,552,501.2,561.6,510.8]
  ]){
    const s=design({L:l*25.4,W:w*25.4,H:h*25.4,glue:h*25.4+2,parameterValues:{lidClearance:1.6}}).box;
    const g=geomOf(s,2),[lid,base]=g.rigidProduction.parts;
    close(base.w,bw);close(base.h,bh);close(lid.w,lw);close(lid.h,lh);
    for(const part of [lid,base]){
      close(part.tabMm,.5*25.4);close(part.innerReturnMm,16);
      const [a,b]=part.tabs[0];
      close(Math.abs(a[0]-b[0]),12.7);close(Math.abs(a[1]-b[1]),12.7);
    }
    assert.equal(paperTargets(g).filter(t=>t.hidden).length,4);
    assert.equal(g.rigidProduction.fit.exposedWallMm,0);
  }
});

function solids(objects,eps=.001){
 const boxes=[];
 for(const [id,m] of objects){
   if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
   const b=new OBB().fromBox3(m.geometry.boundingBox);
   if(b.halfSize.toArray().some(x=>x<eps))continue;
   b.halfSize.addScalar(-eps);
   b.center.applyMatrix4(m.matrixWorld);
   b.rotation.setFromMatrix4(m.matrixWorld);
   boxes.push([id,b]);
 }
 return boxes;
}
function intersections(objects){
 const boxes=solids(objects),pairs=[];
 for(let j=1;j<boxes.length;j++)for(let i=0;i<j;i++){
  const [a,q]=boxes[i],[b,r]=boxes[j];
  if(q.intersectsOBB(r,1e-9))pairs.push(a+'|'+b);
 }
 return pairs;
}
function inside(poly,[u,v]){
 let yes=false;
 for(let i=0;i<poly.length;i++){
 const [a,b]=poly[i],[c,d]=poly[(i+1)%poly.length],p=Math.max(0,Math.min(1,((u-a)*(c-a)+(v-b)*(d-b))/((c-a)**2+(d-b)**2)));
 if(Math.hypot(u-a-(c-a)*p,v-b-(d-b)*p)<.001)return true;
 if((b>v)!=(d>v)&&u<(c-a)*(v-b)/(d-b)+a)yes=!yes;
 }
 return yes;
}

test('10 boards, 7 insert pieces, 4,005 assembly and lift/slide/flip poses without solid overlap',()=>{
  for(const [L,W,H,glue,t,gap] of [[200,150,80,35,2,3],[60,50,20,18,1.5,1.6],
    [305,254,102,105,3,3],[60,254,20,22,2,1.6],[305,50,102,18,2.5,1.6]]){
    const {root,g,boards,accessories,pose,dispose,pieces}=fixture({...accessoriesOn,lidClearance:gap,insertHeight:H-2},{L,W,H,glue},t);
    try{
      const objects=[...boards,...[...accessories].filter(([id])=>id?.startsWith('insert-'))];
      assert.equal(objects.length,17);
      const front=limits(boards.get('base-front')),end=limits(boards.get('base-right'));
      assert.deepEqual(front,[-t,.5,0,L+t,H+.5,t]);
      assert.deepEqual(end,[L,.5,-W,L+t,H+.5,0]);
      close(limits(boards.get('lid-left'))[3],-t-gap/2);
      close(limits(boards.get('lid-front'))[2],t+gap/2);
      close(limits(boards.get('lid-back'))[5],-W-t-gap/2);
      close(limits(boards.get('lid-right'))[0],L+t+gap/2);
      for(let k=0;k<=800;k++){
        pose(Math.min(100,k/4),Math.max(0,k/4-100));
        assert.deepEqual(intersections(objects),[],[L,W,H,t,k].join('/'));
      }
      close(limits(boards.get('base-bottom'))[1],limits(boards.get('lid-top'))[1]);
      assert.ok(limits(boards.get('lid-top'))[0]>L+t);
      // Both liner textures are upright viewed from above on the opened box.
      const [x,y,X,Y]=g.sbb;
      for(const id of ['lid-liner','base-liner']){
        const m=accessories.get(id),{uv,position}=m.geometry.attributes;
        const world=i=>new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld);
        close(world(1).x-world(0).x,(uv.getX(1)-uv.getX(0))*(X-x),.001);
        close(world(2).z-world(0).z,(uv.getY(0)-uv.getY(2))*(Y-y),.001);
        assert.ok(world(2).z>world(0).z&&world(1).x>world(0).x);
      }
      const folderCovers=pieces.map(pc=>pc.pg.children.find(obj=>obj.userData.accessory==='rigid-tray-cover'));
      for(const pc of folderCovers){
        const {previewOffsetMm:e,previewRadiusMm:r}=pc.userData;
        assert.ok(Math.sqrt(3)*(r-e)<r);
      }
      let count=0;
      root.traverseVisible(m=>{
        if(!m.isMesh||m.userData.accessory!=='rigid-tray-cover')return;
        const part=g.rigidProduction.parts.find(p=>p.id===m.userData.sourcePanelId);
        const {uv}=m.geometry.attributes;
        for(let i=0;i<uv.count;i++){
          const point=[x+uv.getX(i)*(X-x)-part.x,y+(1-uv.getY(i))*(Y-y)-part.y];
          assert.ok(inside(part.outline,point),m.name+' waste '+point);
          assert.ok(!part.tabs.some(poly=>inside(poly,point)),m.name+' hidden tab '+point);
          count++;
        }
      });
      assert.ok(count>2000);
    }finally{dispose();}
  }
});
test('Two continuous sheets and two liners survive a full design round trip, no press release',async()=>{
  const doc=design({parameterValues:accessoriesOn});
  const state={...doc.box,...doc.design},g=geomOf(state,2);
  const proof=addRigidProof(state,g);
  assert.equal(proof.layers.length,22);
  for(const p of g.rigidProduction.parts.filter(p=>p.kind==='wrap')){
    const bands=proof.layers.filter(l=>l.panelId===p.id&&l.name?.startsWith('跨棱线'));
    assert.equal(bands.length,2);
    close(bands[0].x+bands[0].w/2-p.x-p.w/2,-71.4);
    close(bands[1].x+bands[1].w/2-p.x-p.w/2,-59.16);
  }
  assert.equal(addRigidProof({...state,...proof},g),null);
  const saved=JSON.parse(JSON.stringify(makeProject({...state,...proof},doc.meta)));
  const restored=projectFieldsOf(saved);
  assert.deepEqual(restored.layers,proof.layers);
  assert.deepEqual(restored.layers.filter(l=>l.kind==='text').map(l=>l.rot),[0,0,180,90,-90,0,0,0,180,-90,90,0]);
  const manifest=rigidProductionManifest(restored,geomOf(restored,2));
  assert.equal(manifest.productionAllowed,false);
  assert.equal(manifest.proofOnly,true);
  assert.equal(manifest.boards.length,10);
  assert.equal(manifest.parts.length,11);
  assert.deepEqual(manifest.bleedChecks.map(p=>p.status),Array(4).fill('solid-extends-to-bleed'));
  const result=inspectProject(saved);
  assert.equal(result.print.dieLines,null);
  assert.equal(result.delivery.pressEligible,false);
  assert.equal(result.parameters.selection.level,'L1');
  for(const mode of ['professional','cmyk'])await assert.rejects(exportPDF(restored,{t:2},mode),/禁止投产/);
  await assert.rejects(exportSeparations(restored,{t:2}),/精装盒/);
  const old=structuredClone(doc);
  old.box.parameterValues={rigidProduction:1,wrapTurnIn:20};
  const before=JSON.stringify(old),legacy=geomOf(projectFieldsOf(old),2);
  assert.equal(legacy.rigidProduction.parts.length,11);
  const info=inspectProject(old).parameters;
  assert.equal(info.selection.status,'review-only');
  assert.equal(info.defaults.parameterValues.cornerTab,0);
  assert.ok(legacy.rigidProduction.parts.every(p=>!p.outline));
  assert.equal(legacy.rigidProduction.fit,undefined);
  assert.throws(()=>changeTemplate(projectFieldsOf(old),tpl),/另建 L1/);
  assert.equal(JSON.stringify(old),before);
  assert.throws(()=>editDesign(old,{box:{parameterValues:{cornerTab:12.7,lidClearance:3}}}),/坐标不同/);
});

test('Agent targets wrap regions, never the board, and respects cover and orientation',()=>{
  const {geometry:g}=catalog({tpl,box:{}});
  assert.equal(g.paperTargets.length,12);
  const targets=new Map(g.paperTargets.map(t=>[t.key,t]));
  assert.equal(targets.get('base-front').frame.height,47);
  assert.equal(g.nominalFit.perSideGapMm,1.5);
  const text={kind:'text',content:'A1 ↑',font:'Arial',color:'#113355',size:6};
  const make=layers=>createDesign({tpl,name:'L1',layers});
  const doc=make(['lid-front','lid-back','lid-left','lid-right','base-front','base-back','base-left','base-right']
    .map(key=>({...text,placement:targets.get(key).placement})));
  assert.deepEqual(doc.design.layers.map(l=>l.rot),[0,180,90,-90,0,180,-90,90]);
  assert.throws(()=>make([{...text,placement:{panelId:'lid-front'}}]),/不属于裱纸/);
  assert.throws(()=>make([{...text,placement:{panelId:'base-wrap',faceId:'lid-back'}}]),/不含定位区/);
  assert.throws(()=>editDesign(doc,{box:{glue:82}}),/遮挡/);
});

test('L1 access and stock, fit and size boundaries',()=>{
  for(const query of ['RLB','rigid box','精装礼盒','灰板','精装天地盖'])
    assert.deepEqual(catalog({query}).templates.map(t=>t.tpl),[tpl]);
  for(const query of ['精装抽屉','心形精装天地盖','rigid drawer','书型盒','肩颈天地盖','磁吸精装酒盒'])
    assert.equal(catalog({query}).total,0);
  for(const box of [{L:305.1},{W:254.1},{H:102.1},{glue:82.1},{matId:'sbs350'},
    ...[{wrapTurnIn:14.9},{wrapTurnIn:20.1},{rigidProduction:0},{cornerTab:0,lidClearance:.8},
      {lidClearance:1.9},{cornerTab:12.6},{rigidInsert:1,insertHeight:80}].map(parameterValues=>({parameterValues}))]){
    assert.throws(()=>design(box),Error,JSON.stringify(box));
  }
  for(const [matId,t] of [['grey15',1.5],['grey20',2],['grey25',2.5],['grey30',3]]){
    const doc=design({matId,H:20,glue:20+t,parameterValues:{wrapTurnIn:15}});
    const state=projectFieldsOf(JSON.parse(JSON.stringify(doc)));
    close(geomOf(state,t).rigidProduction.fit.exposedWallMm,0);
  }
});
