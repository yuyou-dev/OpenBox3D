import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {intersections,inside} from './helpers/rigid-solids.mjs';
import {geomOf} from '../src/dieline/geom.js';
import {initialBox,changeTemplate} from '../src/dieline/templateChange.js';
import {Folder,makePieces} from '../src/render3d/fold.js';
import {catalog,createDesign,editDesign,inspectProject} from '../src/agent/design.js';
import {addRigidProof} from '../src/design/rigidProof.js';
import {frameOf,localPoint} from '../src/design/panelSpace.js';
import {makeProject,projectFieldsOf} from '../src/projects/projects.js';
import {rigidBlankSVG,rigidProductionManifest} from '../src/export/rigidProduction.js';
import {exportPDF} from '../src/export/pdf.js';
import {exportSeparations} from '../src/export/separations.js';
import {dxfDocument} from '../src/export/dxf.js';

const drawer='rigid-drawer',book='rigid-book-magnetic';
const close=(a,b,eps=.00001)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
function fixture(tpl,[L,W,H]){
  const s={...initialBox(tpl),L,W,H};
  Object.assign(s.parameterValues,{rigidInsert:1,baseLiner:1});
  const g=geomOf(s,2),folder=new Folder(T,g.sbb);
  const pieces=makePieces(tpl,L,W,H,2,s.glue,s.parameterValues,g);
  const root=folder.build(pieces,2,new T.MeshPhysicalMaterial(),new T.MeshStandardMaterial());
  const solid=[],paper=[];
  root.traverse(m=>{
    if(!m.isMesh)return;
    const {accessory,panel,panelId,sourcePanelId}=m.userData;
    if(accessory==='case-board'||accessory==='rigid-insert'||panel)solid.push([panelId||sourcePanelId||panel.panelId,m]);
    if(sourcePanelId&&accessory!=='rigid-insert')paper.push(m);
  });
  function pose(k,open=0){
    pieces.forEach(pc=>pc.lidOpen=open);
    folder.applyFold(pieces,k);
    root.updateMatrixWorld(true);
  }
  pose(100);
  return {g,solid,paper,pose};
}

// Independent right/down directions as seen from each finished side in the review camera.
const views={
  front:[[1,0,0],[0,-1,0]],back:[[-1,0,0],[0,-1,0]],
  left:[[0,0,1],[0,-1,0]],right:[[0,0,-1],[0,-1,0]],
  top:[[1,0,0],[0,0,1]],bottom:[[1,0,0],[0,0,-1]]
};
function readSide(f,boardId,faceId,view){
  const {g,paper,solid}=f,[x,y,X,Y]=g.sbb;
  const face=g.rigidProduction.faces.find(p=>p.id===faceId),frame=frameOf(face);
  const board=solid.find(([id])=>id===boardId)[1];
  const centre=new T.Box3().setFromObject(board,true).getCenter(new T.Vector3());
  const [right,down]=views[view].map(v=>new T.Vector3(...v));
  const toward=new T.Vector3().crossVectors(right,down);
  function sample(u,v){
    const origin=centre.clone().addScaledVector(right,u).addScaledVector(down,v).addScaledVector(toward,-30);
    const meshes=paper.filter(m=>m.userData.sourcePanelId===face.panelId);
    const [hit]=new T.Raycaster(origin,toward).intersectObjects(meshes,false);
    assert.ok(hit,faceId+' missing');
    return localPoint(frame,x+hit.uv.x*(X-x),y+(1-hit.uv.y)*(Y-y));
  }
  const [a,b]=sample(0,0),[u,v]=sample(7,5);
  close(u-a,7,.04);close(v-b,5,.04);
  close(a,frame.width/2,1.1);close(b,frame.height/2,1.1);
}

for(const tpl of [drawer,book]){
  const sleeve=tpl===drawer,code=sleeve?'RDR':'RBM';
  test(code+' nine boards, seven inserts, 4,806 collision samples and readable printed UVs',()=>{
    const sizes=sleeve?[[101.6,101.6,50.8],[203.2,152.4,63.5],[254,177.8,76.2],[254,101.6,50.8],[101.6,177.8,76.2]]:
      [[203.2,152.4,76.2],[254,203.2,76.2],[304.8,228.6,101.6],[152.4,101.6,101.6],[304.8,101.6,50.8]];
    for(const dims of [[152.4,101.6,50.8],...sizes]){
      const f=fixture(tpl,dims),{solid,paper,g,pose}=f;
      assert.equal(solid.length,16);
      for(const [key,view] of Object.entries(sleeve?{left:'left',right:'right',top:'top',bottom:'bottom'}:
        {'magnetic-flap':'front',spine:'back',lid:'top','case-bottom':'bottom'})){
        const board=(sleeve?'rigid-sleeve-':'book-')+key;
        readSide(f,board,sleeve?'sleeve-'+key:'case-'+({front:'flap',top:'top',back:'spine',bottom:'bottom'})[view],view);
      }
      for(const key of ['left','right','front','back','bottom']){
        const view=sleeve?{left:'back',right:'front',front:'left',back:'right',bottom:'bottom'}[key]:key;
        readSide(f,(sleeve?'drawer-':'book-')+key,'base-'+key,view);
      }
      for(let i=0;i<=800;i++){
        pose(Math.min(100,i/4),Math.max(0,i/4-100));
        assert.deepEqual(intersections(solid),[],code+' '+dims+' #'+i);
      }
      const [x,y,X,Y]=g.sbb;
      for(const mesh of paper){
        const p=g.rigidProduction.parts.find(p=>p.id===mesh.userData.sourcePanelId);
        const {uv,position}=mesh.geometry.attributes;
        for(let i=0;i<uv.count;i++){
          const point=[x+uv.getX(i)*(X-x)-p.x,y+(1-uv.getY(i))*(Y-y)-p.y];
          if(p.outline)assert.ok(inside(p.outline,point),p.id+' samples waste at '+point);
          else assert.ok(point.every((v,j)=>v>=-.001&&v<=[p.w,p.h][j]+.001));
        }
        if(p.id==='base-liner'){
          const world=i=>new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
          for(let j=1;j<4;j++){
            close(world(j).x-world(0).x,(uv.getX(j)-uv.getX(0))*(X-x),.001);
            close(world(j).z-world(0).z,(uv.getY(0)-uv.getY(j))*(Y-y),.001);
          }
        }
      }
    }
  });

  test(code+' proof, stock restrictions, old files and production gate',async()=>{
    const result=catalog({tpl,box:{}}),{nominalFit:fit,paperTargets}=result.geometry;
    assert.equal(fit.boardMm,2);
    assert.deepEqual(result.geometry.printableProcesses,[]);
    assert.ok(result.geometry.proofProcesses.includes('uv'));
    assert.equal(catalog({tpl}).defaults.glue,undefined);
    assert.deepEqual([...new Set(paperTargets.map(t=>t.placement.panelId))],
      sleeve?['sleeve-wrap','base-wrap']:['case-wrap','case-liner','base-wrap']);
    const create=box=>createDesign({tpl,name:'L1',box,layers:[]});
    for(const box of [{matId:'grey25'},{W:91},{H:102},{L:400},{glue:22},
      ...[{lidOpen:101},{wrapTurnIn:19},{cornerTab:0},{rigidProduction:0},{rigidInsert:1,insertHeight:52}].map(parameterValues=>({parameterValues}))]){
      assert.throws(()=>create(box),Error,JSON.stringify(box));
    }
    const doc=create({parameterValues:{rigidInsert:1,baseLiner:1}});
    const state=projectFieldsOf(doc),g=geomOf(state,2),proof=addRigidProof(state,g);
    assert.equal(proof.layers.length,sleeve?18:19);
    const copy=JSON.parse(JSON.stringify(makeProject({...state,...proof},doc.meta)));
    const restored=projectFieldsOf(copy);
    assert.deepEqual(restored.layers,proof.layers);
    const manifest=rigidProductionManifest(restored,g);
    assert.equal(manifest.pdfProofHeaderMm,6);
    assert.equal(manifest.productionAllowed,false);
    assert.equal(manifest.designProfile,code+'-L1');
    assert.equal(manifest.boards.length,9);
    assert.equal(manifest.parts.length,sleeve?10:11);
    assert.equal(manifest.parts.map(rigidBlankSVG).join('').split('<circle ').length-1,sleeve?0:4);
    assert.equal(dxfDocument(restored,{t:2}).lineN,64);
    const report=inspectProject(copy);
    assert.equal(report.print.dieLines,null);
    assert.equal(report.delivery.pressEligible,false);
    assert.equal(report.parameters.selection.level,'L1');
    for(const mode of ['professional','cmyk'])await assert.rejects(exportPDF(restored,{t:2},mode),/禁止投产/);
    await assert.rejects(exportSeparations(restored,{t:2}),/精装盒/);
    assert.throws(()=>editDesign(copy,{box:{matId:'grey15'}}));
    const old=structuredClone(doc);
    old.box.parameterValues={};
    const prior=projectFieldsOf(old);
    assert.equal(geomOf(prior,2).rigidProduction,undefined);
    assert.throws(()=>changeTemplate(prior,tpl),/旧稿/);
    assert.throws(()=>geomOf({...initialBox(sleeve?'rigid-drawer-ribbon':'rigid-book-window'),parameterValues:state.parameterValues},2));
  });
}

// Nominal bounding boxes read from the eight 1:1 samples (mm), excluding bleed.
// check-rigid-cases.py separately compares every vector, board and registration.
test('supplier wrap sizes stay fixed independently of the parametric model',()=>{
  for(const [tpl,L,W,H,w,h,l,b] of [
    [drawer,101.6,101.6,50.8,351.9,141.6,247.2,247.2],
    [drawer,152.4,101.6,50.8,351.9,192.4,298,247.2],
    [drawer,203.2,152.4,63.5,478.9,243.2,374.2,323.4],
    [drawer,254,177.8,76.2,555.1,294,450.4,374.2],
    [book,152.4,101.6,50.8,195.575,369.975,298,247.2],
    [book,203.2,152.4,76.2,246.375,522.375,399.6,348.8],
    [book,254,203.2,76.2,297.175,623.975,450.4,399.6],
    [book,304.8,228.6,101.6,347.975,725.575,552,475.8]
  ]){
    const {parts}=geomOf({...initialBox(tpl),L,W,H},2).rigidProduction;
    const [outer,tray]=parts.filter(p=>p.kind==='wrap');
    close(outer.w,w);close(outer.h,h);close(tray.w,l);close(tray.h,b);
  }
});

test('a paper face picked over a full-sheet layer survives navigation to artwork only',async()=>{
  globalThis.location={search:''};
  const {store}=await import('../src/state/store.js');
  const picked={panelId:'base-wrap',faceId:'base-right',sheetMm:[10,15],layerIds:[8]};
  store.reset({...initialBox(drawer),view:'three',picked,sel:8});
  store.set({view:'design'});
  assert.equal(store.get().picked,picked);
  store.set({view:'structure'});
  assert.equal(store.get().picked,null);
});
