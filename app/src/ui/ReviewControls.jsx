import {HOSTED_MODE} from '../config/runtime.js';
import {t,faceLabel} from './language.js';
import {caseOf} from '../dieline/rigidCase.js';
import {reviewViewsOf} from '../render3d/productCamera.js';
import React from 'react';
import {store} from '../state/store.js';

const views = {内侧:'Inside',左侧:'Left',右侧:'Right',顶面:'Top',底面:'Bottom',成盒:'Folded',近景:'Detail',展开:'Flat'};
export const initialReview = {view:'成盒',check:'art',gray:true};
export function ReviewControls({s,shot,update}) {
  const shell=caseOf(s)?.kind;
  const paper=(shell||s.tpl==='rigid-lid-base')&&s.parameterValues?.rigidProduction===1;
  const cover=shell==='book'?t('书壳里纸','Inside case'):shell==='sleeve'?t('外套','Sleeve'):t('上盖内侧','Inside lid');
  return <div className="review-controls" role="group" aria-label={t('审稿视图','Review views')}>
    <div className="segmented">{Object.keys(reviewViewsOf(s)).map(view=>
      <button key={view} aria-pressed={shot.view===view} onClick={()=>update({...shot,view,part:''})}>{paper&&view==='展开'?t('面纸展开','Flat sheets'):t(view,views[view] || faceLabel(view))}</button>)}</div>
    {!HOSTED_MODE&&shot.view==='内侧'&&<div className="segmented" role="group" aria-label={t('查看内侧','Interior detail')}>
      {[['',t('两件','Both')],['lid',cover],['base',shell==='sleeve'?t('内抽','Drawer'):t('底盒内侧','Inside base')]].map(([part,label])=>
        <button key={part} title={!shell&&part==='lid'?t('上盖已翻放，外墙文字随盖翻转','The lid is upside down. Check outside text when closed.'):undefined} aria-pressed={(shot.part||'')===part} onClick={()=>update({...shot,part})}>{label}</button>)}
    </div>}
    <select aria-label={t('审稿工艺检查','Inspect finishes')} value={shot.check} onChange={e=>update({...shot,check:e.target.value})}>
      <option value="art">{t('完整彩稿','Artwork')}</option><option value="foil">{t('金银箔覆盖','Foil')}</option>
      <option value="emb">{t('击凸与击凹','Relief')}</option><option value="suv">{t('局部 UV','Spot UV')}</option>
      <option value="gloss">{t('亮面通道','Gloss')}</option><option value="holo">{t('镭射覆盖','Holographic')}</option>
    </select>
    <button className="button" aria-pressed={shot.gray} onClick={()=>update({...shot,gray:!shot.gray})}>{shot.gray?t('中性灰衬底','Neutral gray'):t('原影棚衬底','Studio')}</button>
    <button className="button" onClick={()=>store.set({view:'design'})}>{s.sel==null?t('编辑图稿','Edit artwork'):t('编辑选区 #','Edit #')+s.sel}</button>
  </div>;
}
