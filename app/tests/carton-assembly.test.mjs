import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDesign, geometryOf, thicknessOf } from '../src/agent/design.js';
import { Folder, makePieces } from '../src/render3d/fold.js';
import { EXPANSION_ENTRIES } from '../src/dieline/expansionRegistry.js';

const bases=['ste','rte','lock-bottom','auto-bottom'];
const variants=EXPANSION_ENTRIES.filter(x=>bases.includes(x.baseTpl)).map(x=>x.tplId || x.id);
for (const tpl of [...bases,...variants]) test(`${tpl} 辅翼与对应盖片在同一端，展开和成型一致`,()=>{
  const project=createDesign({name:tpl,tpl});
  const {L,W,H,glue,parameterValues}=project.box;
  const g=geometryOf(project), t=thicknessOf(project);
  const folder=new Folder(THREE,g.sbb), material=new THREE.MeshBasicMaterial();
  const pieces=makePieces(tpl,L,W,H,t,glue,parameterValues,g);
  const root=folder.build(pieces,t,material,material);
  const bounds=node=>new THREE.Box3().setFromObject(node.mesh,true);
  const wings=folder.nodes.filter(n=>['dust','lock-second','auto-wing'].includes(n.spec.shape));
  assert.equal(wings.length,4);
  for (const fold of [0,100]) {
    folder.applyFold(pieces,fold);
    root.updateMatrixWorld(true);
    for (const node of wings) {
      const b=bounds(node), top=node.spec.uv[1]<0;
      const edge=fold===0 ? (top ? b.max.z+H : b.min.z) : ((b.min.y+b.max.y)/2 - (top ? H : 0));
      assert.ok(Math.abs(edge)<=t,`${tpl} ${fold}% ${node.spec.shape} 偏离 ${top?'顶':'底'}缘 ${edge} mm`);
    }
  }
  root.traverse(o=>o.geometry?.dispose()); material.dispose();
});
