// GLB is a browser model download, outside the production-document artifact sink.
export function downloadGLB(buffer,name){
  const url=URL.createObjectURL(new Blob([buffer],{type:'model/gltf-binary'})),a=document.createElement('a');
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
