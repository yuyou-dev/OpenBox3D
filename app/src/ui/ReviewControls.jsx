import {t,faceLabel} from './language.js';
import {reviewViews} from '../render3d/productCamera.js';
import React from 'react';
import {store} from '../state/store.js';

const views = {成盒:'Folded',近景:'Detail',展开:'Flat'};
export const initialReview = {view:'成盒',check:'art',gray:true};
export function ReviewControls({s,shot,update}) {
  const paper=s.tpl==='rigid-lid-base'&&s.parameterValues?.rigidProduction===1;
  return <div className="review-controls" role="group" aria-label={t('审稿视图','Review views')}>
    <div className="segmented">{Object.keys(reviewViews).map(view=>
      <button key={view} aria-pressed={shot.view===view} onClick={()=>update({...shot,view})}>{paper&&view==='展开'?t('面纸展开','Flat sheets'):t(view,views[view] || faceLabel(view))}</button>)}</div>
    <select aria-label={t('审稿工艺检查','Inspect finishes')} value={shot.check} onChange={e=>update({...shot,check:e.target.value})}>
      <option value="art">{t('完整彩稿','Artwork')}</option><option value="foil">{t('金银箔覆盖','Foil')}</option>
      <option value="emb">{t('击凸与击凹','Relief')}</option><option value="suv">{t('局部 UV','Spot UV')}</option>
      <option value="gloss">{t('亮面通道','Gloss')}</option><option value="holo">{t('镭射覆盖','Holographic')}</option>
    </select>
    <button className="button" aria-pressed={shot.gray} onClick={()=>update({...shot,gray:!shot.gray})}>{shot.gray?t('中性灰衬底','Neutral gray'):t('原影棚衬底','Studio')}</button>
    <button className="button" onClick={()=>store.set({view:'design'})}>{s.sel==null?t('编辑图稿','Edit artwork'):t('编辑选区 #','Edit #')+s.sel}</button>
  </div>;
}
