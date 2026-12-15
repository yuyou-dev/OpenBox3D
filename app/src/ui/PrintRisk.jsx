import { layerDomId } from '../design/identity.js';
import React from 'react';
import {layerPolygon} from '../design/layerFootprint.js';
import {panelName} from '../design/panelSpace.js';
import {store} from '../state/store.js';

// Sheet coordinates match the numbers returned by inspect. Keep the artwork
// footprint separate from the actual cut and measured bleed failures.
export function PrintRisk({issue,g,layer}){
  const [x,y,X,Y]=g.sbb,span=Math.max(X-x,Y-y),pad=span*.035;
  const hole=g.holes?.find(h=>h.id===issue.holeId);
  const {edge,locations=[]}=issue;
  return <details style={{margin:'4px 0 8px'}}>
    <summary style={{cursor:'pointer',color:'var(--ink)'}}>{panelName(issue.panelId)} · 定位与处理</summary>
    <svg viewBox={[x-pad,y-pad,X-x+2*pad,Y-y+2*pad].join(' ')} role="img" aria-label="风险所在刀版" style={{width:'100%',maxHeight:174,display:'block'}}>
      {g.segs.map((s,i)=><polyline key={i} points={s.pts.join(' ')} fill="none" vectorEffect="non-scaling-stroke"
        stroke={s.t==='cut'?'#6a6a69':'#b7c4ca'} strokeDasharray={s.t==='cut'?undefined:'4 3'}/>)}
      <polygon points={layerPolygon(layer).join(' ')} fill="#c9b46866" stroke="#927828" vectorEffect="non-scaling-stroke"/>
      {edge&&<polyline points={[edge.from,edge.to].join(' ')} fill="none" stroke="#c22247" strokeWidth={span*.008}/>}
      {hole&&<polygon points={hole.pts.join(' ')} fill="none" stroke="#c22247" strokeWidth={span*.007}/>}
      {locations.map(({at},i)=><circle key={i} cx={at[0]} cy={at[1]} r={span*.01} fill="#c22247"/>)}
    </svg>
    <div>金色表示图层外框{edge||hole?'，红色标出风险位置':''}。{issue.repair}</div>
    <button className="button" style={{marginTop:6}} onClick={()=>store.set({sel:layer.id,view:'design',picked:null})}>在图稿中选中 #{layerDomId(layer.id)}</button>
  </details>;
}
