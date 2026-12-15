import {store} from '../state/store.js';
import {layoutSVG,layoutNamespace} from './model.js';
import {getOutputSink} from '../export/download.js';
import {exportDeliveryReport} from '../export/deliveryReport.js';
export async function exportLayoutSVG(layer,options={}){
  const output=options.output || getOutputSink();
  if(!options.output)await exportDeliveryReport(store.get(),null,{output});
  return output(new Blob([layoutSVG(layer.layout,layer.id,layer.w,layer.h)],{type:'image/svg+xml'}),`layout-${Number.isSafeInteger(layer.id)?layer.id:'artwork'}-RGB-unverified.svg`);
}
