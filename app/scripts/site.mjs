import {readFileSync} from 'node:fs';

export function staticExamples() {
  let pages;
  return {
    name:'openbox3d-distribution',
    apply:'build',
    configResolved(config) { pages = config.mode === 'pages'; },
    generateBundle() {
      this.emitFile({type:'asset',fileName:'LICENSE.txt',source:readFileSync(new URL('../../LICENSE',import.meta.url))});
      if (!pages) return;
      for (const id of ['umbra','flux','nova','tea','mist','cocoa']) {
        const fileName = 'examples/'+id+'.boxproj';
        this.emitFile({type:'asset',fileName,source:readFileSync(new URL('../../'+fileName,import.meta.url))});
      }
    }
  };
}
