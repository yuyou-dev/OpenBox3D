import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createDesign,editDesign,geometryOf,panelGeometry,preflightOfProject,thicknessOf} from '../src/agent/design.js';
import {assortmentOf} from '../src/catalog/assortment.js';
import {makePieces,Folder} from '../src/render3d/fold.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} ≠ ${b}`);
function inspect(tpl,box,check) {
  const project=createDesign({name:tpl,tpl,box});
  const {L,W,H,glue}=project.box,t=thicknessOf(project),g=geometryOf(project);
  const parts=makePieces(tpl,L,W,H,t,glue,{},g);
  const folder=new Folder(T,g.sbb),mat=new T.MeshBasicMaterial();
  folder._dims={L,W,H,t};
  const root=folder.build(parts,t,mat,mat);
  const pose=(fold,opening)=>{
    folder.applyFold(parts,fold,opening);
    root.updateMatrixWorld(true);
    const bounds={};
    root.traverse(m=>{
      if(m.userData.panel?.panelId)bounds[m.userData.panel.panelId]=new T.Box3().setFromObject(m,true);
    });
    return bounds;
  };
  try {check({project,g,parts,folder,root,pose,t});}
  finally {root.traverse(o=>o.geometry?.dispose());mat.dispose();}
}

for (const tpl of ['drawer','lidbase']) {
  test(`${tpl} · 每片角耳与五点刀线对应，闭合时仅贴合接收面，内外印面符合实际法向`,()=>{
    for(const [L,W,H] of assortmentOf(tpl).sizes)inspect(tpl,{L,W,H},({project,g,folder,root,pose})=>{
      const panels=pose(100),brief=panelGeometry(g,project);
      for(const p of brief.panels){
        const part=p.panelId.split('-')[0];
        const expected=part==='drawer'?'inside':'outside';
        assert.equal(p.surface,expected,p.panelId);
        if(part==='sleeve')continue;
        let mesh;
        root.traverse(m=>{if(m.userData.panel?.panelId===p.panelId)mesh=m;});
        assert.equal(mesh.userData.panel.surface,expected);
        const centre=panels[part+(part==='lid'?'-top':'-bottom')].getCenter(new T.Vector3());
        centre.y+=(part==='lid'?-1:1)*5;
        const d=panels[p.panelId].getCenter(new T.Vector3()).sub(centre);
        assert.equal(new T.Vector3(0,0,1).transformDirection(mesh.matrixWorld).dot(d)<0,expected==='inside');
      }
      const ears=folder.nodes.filter(n=>n.spec.shape==='ear');
      assert.equal(ears.length,tpl==='drawer'?4:8);
      const names=new Set();
      for(const {mesh,spec} of ears){
        const source=brief.glueAreas.find(p=>p.id==='part:'+spec.tabId);
        assert.ok(source,`角耳 ${spec.tabId} 未登记为避让区`);
        names.add(spec.tabId);
        assert.equal(source.pts.length,5);
        const outline=g.fills[g.trayEars[spec.tabId].index];
        assert.deepEqual(outline,source.pts);
        assert.ok(g.segs.some(s=>s.t==='cut' && s.pts===outline));
        assert.equal(spec.outline.length,5);
        for(const [x,y] of spec.outline){
          const [u,v]=mesh._previewMap(x,y);
          assert.ok(source.pts.some(([a,b])=>Math.hypot(u-a,v-b)<1e-5),`${spec.tabId} ${u},${v}`);
        }
        const ear=new T.Box3().setFromObject(mesh,true);
        const [part,,side]=spec.tabId.split('-');
        const wall=panels[part+'-'+side];
        near(Math.max(wall.min.x,ear.min.x),Math.min(wall.max.x,ear.max.x));
        assert.ok(ear.min.y>wall.min.y&&ear.max.y<wall.max.y);
      }
      assert.equal(names.size,ears.length);
    });
  });
  test(`${tpl} · 角耳上工艺被拦截，深墙叠耳需提示，源工程仍可重开`,()=>{
    const p=createDesign({name:tpl,tpl}),{H}=p.box;
    const foil=editDesign(p,{layers:[{kind:'shape',x:H/2,y:H/2,w:3,h:3,finish:'foil',color:'#ffff00'}]});
    assert.ok(preflightOfProject(foil).errors.some(e=>e.code==='FINISH_ON_GLUE'));
    const deep=editDesign(p,{box:{W:50,H:40}});
    assert.ok(preflightOfProject(deep).warnings.some(e=>e.code==='TRAY_TAB_OVERLAP'&&e.overlapMm>28));
    assert.equal(geometryOf(structuredClone(deep)).cutPath,geometryOf(deep).cutPath);
    const warnings=preflightOfProject(p).warnings;
    assert.ok(!warnings.some(e=>e.code==='TRAY_TAB_OVERLAP'));
    if(tpl==='lidbase')near(warnings.find(w=>w.code==='LID_TAB_CLEARANCE').gapMm,0);
  });
}

test('内抽 · 明确闭合时居中，抽出后先脱离再落桌，省略时保留历史姿态',()=>{
  for(const [L,W,H] of assortmentOf('drawer').sizes)inspect('drawer',{L,W,H},({pose,t})=>{
    const legacy=pose(100);
    near(legacy['sleeve-top'].min.x-legacy['drawer-bottom'].min.x,L*.15);
    const closed=pose(100,0),shell=closed['sleeve-top'],bottom=closed['drawer-bottom'];
    near(shell.min.x+shell.max.x,bottom.min.x+bottom.max.x);
    const table=closed['sleeve-bottom'].min.y;
    let last=bottom.max.x;
    for(let o=1;o<=100;o++){
      const p=pose(100,o),tray=p['drawer-bottom'];
      assert.ok(tray.max.x<last);
      last=tray.max.x;
      if(last+t>=shell.min.x){
        near(tray.min.y,bottom.min.y);
        assert.ok(p['drawer-front'].max.y<shell.min.y);
      }else assert.ok(tray.min.y>table-1e-6);
      if(o===100){
        near(tray.min.y,table);
        near(shell.min.x-last-t,8);
      }
    }
  });
});

test('天地盖 · 成型后竖直离盒再移盖，盖裙在落桌前完全脱离底盒',()=>{
  for(const [L,W,H] of assortmentOf('lidbase').sizes)inspect('lidbase',{L,W,H},({pose,t})=>{
    const legacy=pose(100),closed=pose(100,0),table=closed['base-bottom'].min.y;
    assert.deepEqual(legacy,closed);
    const base=closed['base-right'],lid=closed['lid-left'];
    for(let o=1;o<=100;o++){
      const p=pose(100,o),skirt=p['lid-left'];
      assert.deepEqual(p['base-right'],base);
      if(o<=25)near(skirt.min.x,lid.min.x);
      else if(o<75)assert.ok(skirt.min.y>base.max.y);
      else assert.ok(skirt.min.x>base.max.x+t);
      if(o===100)near(skirt.min.y,table);
    }
  });
});

test('旧高窄副本 · 区分单耳伸出和同侧叠耳，不改尺寸与交付权限',()=>{
  for(const tpl of ['drawer','lidbase'])inspect(tpl,{L:80,W:40,H:120},({g,project})=>{
    const first=tpl==='drawer'?'drawer-left':'base-left';
    const warnings=preflightOfProject(project).warnings;
    const over=warnings.find(w=>w.panelId===first&&w.code==='TRAY_TAB_OVERRUN');
    assert.ok(over);
    near(over.overrunMm,79.2);
    near(over.overlapMm,40);
    assert.equal(project.box.H,120);
    assert.deepEqual(panelGeometry(g,project).assemblyWarnings.find(w=>w.panelId===first).code,over.code);
  });
});

test('天地盖 · 按四面成型对应关系检查盖裙遮字，隐藏图层和底色除外',()=>{
  for(const [L,W,H] of assortmentOf('lidbase').sizes)inspect('lidbase',{L,W,H},({g,project,pose})=>{
    const bounds=pose(100,0);
    const sides={'base-left':'lid-left','base-right':'lid-right','base-back':'lid-front','base-front':'lid-back'};
    const panels=panelGeometry(g,project).panels;
    for(const [panelId,cover] of Object.entries(sides)){
      const panel=panels.find(p=>p.panelId===panelId);
      const h=bounds[panelId].max.y-bounds[cover].min.y;
      assert.equal(panel.coveredBy,cover);
      near(panel.coveredFromTopMm,h);
      const text=v=>({kind:'text',placement:{panelId,u:.5,v},content:'合',size:3.2,color:'#313223'});
      const withText=editDesign(project,{layers:[
        text(.23),text(.81),{...text(.15),visible:false},
        {kind:'shape',placement:{panelId,u:.5,v:.28},w:20,h:9,color:'#a8412c'}
      ]});
      const issues=preflightOfProject(withText).warnings.filter(w=>w.code==='LID_COVERS_TEXT');
      assert.equal(issues.length,1,panelId);
      assert.equal(issues[0].panelId,panelId);
      assert.equal(issues[0].layerId,1);
      near(issues[0].coveredFromTopMm,h);
      assert.ok(issues[0].repair.includes('下移'));
    }
  });
});

test('双件盒 · 按投影适配画面，抽拉、移盖保留用户方位',async()=>{
  const {BoxEngine}=await import('../src/render3d/engine.js');
  for(const tpl of ['lidbase','drawer'])inspect(tpl,{},({root,pose})=>{
    for(const aspect of [.6,1.34,2])for(const ortho of [false,true]){
      const camera=ortho?new T.OrthographicCamera():new T.PerspectiveCamera(33,aspect,.1,5000);
      const target=new T.Vector3();
      const controls={target,update(){camera.lookAt(target);camera.updateMatrixWorld();}};
      const engine=Object.assign(Object.create(BoxEngine.prototype),{
        T,ready:true,camera,controls,boxRoot:root,props:{tpl,fold:100,opening:0,photoFrame:[aspect*500,500]},
        requestRender(){},applyFold(){pose(100,this.props.opening);}
      });
      const extent=()=>{
        controls.update();
        const b=new T.Box3().setFromObject(root);
        let fill=0;
        for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
          const pt=new T.Vector3(x,y,z).project(camera);
          fill=Math.max(fill,Math.abs(pt.x),Math.abs(pt.y));
        }
        return fill;
      };
      engine.applyFold();engine.frame();
      assert.ok(extent()>.62&&extent()<.78,`${tpl} ${aspect} ${ortho} ${extent()}`);
      assert.ok(camera.position.clone().sub(target).normalize().y>.68,'看得到顶面和内页');
      for(const view of ['top','front','side','iso']){
        engine.setView(view);near(extent(),.68);
      }
      const manual=new T.Vector3(.4,.83,-.2).normalize();
      camera.position.copy(target).addScaledVector(manual,700);controls.update();
      for(const opening of [30,60,100,0]){
        engine.update({...engine.props,opening});engine.stepFrame(5);
        near(camera.position.clone().sub(target).normalize().distanceTo(manual),0);
        near(extent(),.68);
      }
    }
  });
});

test('天地盖 · 名义单边余隙对应成型后的四壁及角耳，刀版注释区分顶底',()=>{
  for(const matId of ['sbs350','sbs400','art300'])for(const [L,W,H] of assortmentOf('lidbase').sizes){
    inspect('lidbase',{matId,L,W,H},({project,root,pose,g,t})=>{
      const closed=pose(100,0);
      const {lidFit}=panelGeometry(g,project);
      near(lidFit.boardMm,t);
      near(lidFit.sideGapMm,closed['lid-right'].min.x-closed['base-right'].max.x);
      near(lidFit.sideGapMm,closed['base-left'].min.x-closed['lid-left'].max.x);
      near(lidFit.endGapMm,closed['lid-front'].min.z-closed['base-back'].max.z);
      near(lidFit.endGapMm,closed['base-front'].min.z-closed['lid-back'].max.z);
      let count=0;
      root.traverse(m=>{
        const name=m._previewSpec?.tabId;
        if(!name?.startsWith('lid-'))return;
        const ear=new T.Box3().setFromObject(m,true);
        const gap=name.endsWith('-right')?ear.min.x-closed['base-right'].max.x:closed['base-left'].min.x-ear.max.x;
        near(lidFit.cornerGapMm,gap);
        count++;
      });
      assert.equal(count,4);
      assert.equal(g.trayFit.warnings.some(w=>w.code==='LID_TAB_CLEARANCE'),lidFit.cornerGapMm<=0);
      assert.equal(g.labels.filter(l=>l.name==='底面').length,1);
      assert.ok(g.labels.some(l=>l.name==='顶面'));
      assert.ok(!g.labels.some(l=>l.name.includes('+1mm/边')));
    });
  }
});

test('天地盖 · 外表沿压线连续，内侧不移，端面不翻转或退化',()=>{
  for(const matId of ['sbs350','sbs400','art300'])inspect('lidbase',{matId},({root,folder,pose,t})=>{
    const walls=folder.nodes.filter(n=>n.depth===1);
    assert.equal(walls.length,8);
    const saved=new Map();
    pose(0);
    root.traverse(o=>{if(o.isMesh)saved.set(o,o.geometry.clone());});
    for(const k of [0,35,41,50,61,67,68,83,100,0]){
      pose(k,0);
      for(const {mesh,parentMesh:parent,frame:f} of walls){
        const {position:p,normal:n,uv}=mesh.geometry.attributes;
        const flat=saved.get(mesh),v=flat.attributes.position;
        assert.deepEqual(uv.array,flat.attributes.uv.array);
        const axis=new T.Vector3(Math.cos(f.rz),Math.sin(f.rz),0);
        let matches=0;
        for(let i=0;i<v.count;i++){
          const pt=new T.Vector3().fromBufferAttribute(p,i);
          if(!k||v.getZ(i)<t/2||v.getY(i)>=.6)near(pt.distanceTo(new T.Vector3().fromBufferAttribute(v,i)),0);
          if(v.getY(i)>.0001||flat.attributes.normal.getZ(i)<.9)continue;
          const expected=new T.Vector3(f.px,f.py,t).addScaledVector(axis,v.getX(i));
          const ink=mesh._previewMap(v.getX(i),0);
          near(Math.hypot(...parent._previewMap(expected.x,expected.y).map((q,j)=>q-ink[j])),0);
          const a=pt.applyMatrix4(mesh.matrixWorld),b=expected.applyMatrix4(parent.matrixWorld);
          near(a.distanceTo(b),0);
          const normal=new T.Vector3().fromBufferAttribute(n,i).transformDirection(mesh.matrixWorld);
          near(normal.dot(new T.Vector3(0,0,1).transformDirection(parent.matrixWorld)),1);
          matches++;
        }
        assert.ok(matches>=2);
        const ids=mesh.geometry.index.array;
        const positions=Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i));
        for(let i=0;i<ids.length;i+=3){
          const a=positions[ids[i]],b=positions[ids[i+1]],c=positions[ids[i+2]];
          const area=b.clone().sub(a).cross(c.clone().sub(a));
          assert.ok(area.dot(new T.Vector3().fromBufferAttribute(n,ids[i]))>1e-10,`${mesh._previewSpec.panelId} / ${k} / ${i}`);
        }
      }
    }
    for(const g of saved.values())g.dispose();
  });
});

test('盖墙改切口时只保留该处的纸芯，带浮雕的相邻墙正常外折',()=>{
  const project=createDesign({tpl:'lidbase',name:'缺一折'}),g=structuredClone(geometryOf(project));
  const {tpl,L,W,H,glue}=project.box,t=thicknessOf(project);
  const rootEdge=panelGeometry(g,project).bridges.find(b=>b.to==='lid-front');
  const crease=g.segs.find(s=>s.t==='crease'&&JSON.stringify(s.pts)===JSON.stringify(rootEdge.pts));
  crease.t='cut';
  const parts=makePieces(tpl,L,W,H,t,glue,{},g);
  const folder=new Folder(T,g.sbb),mat=new T.MeshBasicMaterial();
  folder._dims={L,W,H,t};folder.hasEmb=true;folder.reliefPanels=['lid-right'];
  const root=folder.build(parts,t,mat,mat);
  try {
    const {trayFolds,skipped}=folder.sharedCreases;
    assert.equal(trayFolds.length,7);
    assert.ok(skipped.some(s=>s.panelId==='lid-front'&&s.reason==='partial-or-no-authoritative-crease'));
    const front=folder.nodes.find(n=>n.spec.panelId==='lid-front');
    const right=folder.nodes.find(n=>n.spec.panelId==='lid-right').mesh;
    assert.ok(right.geometry.attributes.position.count>5000);
    assert.ok(front.parentMesh.geometry.groups[3].count && front.mesh.geometry.groups[3].count);
    assert.equal(right.geometry.groups[3].count,0);
    const p=right.geometry.attributes.position;
    for(const k of [0,50,68,87,100]){
      folder.applyFold(parts,k,0);
      assert.ok(p.array.every(Number.isFinite));
    }
    const version=p.version;
    folder.applyFold(parts,100,90);
    assert.equal(p.version,version);
  }finally{root.traverse(m=>m.geometry?.dispose());mat.dispose();}
});
