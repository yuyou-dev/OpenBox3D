import {reviewViews} from '../render3d/productCamera.js';
import React from 'react';
import {store} from '../state/store.js';

export const initialReview = {view:'成盒',check:'art',gray:true};
export function ReviewControls({s,shot,update}) {
  return <div className="review-controls" role="group" aria-label="审稿视图">
    <div className="segmented">{Object.keys(reviewViews).map(view=>
      <button key={view} aria-pressed={shot.view===view} onClick={()=>update({...shot,view})}>{view}</button>)}</div>
    <select aria-label="审稿工艺检查" value={shot.check} onChange={e=>update({...shot,check:e.target.value})}>
      <option value="art">完整彩稿</option><option value="foil">金银箔覆盖</option>
      <option value="emb">击凸与击凹</option><option value="suv">局部 UV</option>
      <option value="gloss">亮面通道</option><option value="holo">镭射覆盖</option>
    </select>
    <button className="button" aria-pressed={shot.gray} onClick={()=>update({...shot,gray:!shot.gray})}>{shot.gray?'中性灰衬底':'原影棚衬底'}</button>
    <button className="button" onClick={()=>store.set({view:'design'})}>{s.sel==null?'编辑图稿':'编辑选区 #'+s.sel}</button>
  </div>;
}
