import {readFileSync} from 'node:fs';

export function staticExamples() {
  return {
    name:'openbox3d-examples',
    apply:(_config,{mode,command})=>mode==='pages' && command==='build',
    generateBundle() {
      for (const id of ['tea','mist','cocoa']) {
        const fileName = 'examples/'+id+'.boxproj';
        this.emitFile({type:'asset',fileName,source:readFileSync(new URL('../../'+fileName,import.meta.url))});
      }
    }
  };
}
