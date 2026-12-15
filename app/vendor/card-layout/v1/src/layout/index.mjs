// Public, DOM-free module boundary shared by host, SDK and service adapters.
export {validateSource,validateRichText,layoutHTML,sourceKey} from './source.mjs';
export {validateLayout,validateSnapshot,renderSnapshot} from './snapshot.mjs';
export {blankSource} from './template.mjs';
export const LAYOUT_MODULE=Object.freeze({id:'layout',sourceSchema:'box3d-layout',sourceVersion:1,snapshotVersion:1,documentVersion:2,units:'mm',fontUnits:'pt'});
export function layoutWriteOperation({mode,id,boardId,layout}){
 if(mode==='update')return {op:'layout.set',args:{id,layout}};
 if(mode==='create')return {op:'node.create',args:{id,type:'layout',boardId,name:layout.source.title,layout,transform:[1,0,0,1,0,0]}};
 throw new Error('Unknown layout write mode');
}

export const LAYOUT_CAPABILITIES=Object.freeze({
 schema:'box3d-lab-capabilities',schemaVersion:1,provider:'Box3D-Card-Studio',moduleVersion:'1.0.1',
 units:{length:'mm',thickness:'mm',fontSize:'pt'},source:{schema:'box3d-layout',schemaVersion:1},snapshot:{schemaVersion:1},
 inputs:['box3d-layout@1'],outputs:['box3d-layout@1+snapshot@1','SVG','RGB vector PDF'],
 operations:{compile:'read-only',export:'read-only',apply:'host transaction with expectedRevision'},
 offlineBundle:true,productionValidation:'unverified',warnings:['RGB output is not PDF/X','Fonts are local; recompile may reflow','Overflow needs explicit approval; source remains complete']
});
