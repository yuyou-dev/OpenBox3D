import {caseOf,caseFit} from './rigidCase.js';
import {featureValuesOf} from './featureParameters.js';
import {slottedCaseDimensions} from './slottedDimensions.js';

export function structuralSpecRowsOf(s,t){
  const fmt=v=>Math.round(v*10)/10;
  if(caseOf(s)){
    const f=caseFit(s,t);
    return f.kind==='book'?[{k:'书壳顶板 / 底板',v:f.caseWidthMm.toFixed(3)+' × '+f.caseDepthMm.toFixed(4)+' mm'},{k:'书壳里纸收进',v:f.linerInsetMm+' mm'}]
      :[{k:'套筒外截面',v:f.sleeveOutsideMm.slice(0,2).map(fmt).join(' × ')+' mm'}];
  }
  const featureValues=featureValuesOf(s);
  const tkNow = Math.min(16, s.W * 0.55);
  const specTpl = {
    'paper-bag-rope': [{ k: '孔位关系', v: '展开 8 孔 → 成袋 4 孔' }, { k: '半侧褶宽', v: fmt(s.W / 2) + ' mm' }],
    'paper-tube-lid-base': [{ k: '筒身外径', v: fmt(s.L + 2*t) + ' mm' }, { k: '筒身外贴面周长', v: fmt(Math.PI*(s.L+2*t)) + ' mm' }],
    'paper-tube-shoulder': [{ k: '肩颈净开口径', v: fmt(s.L - 2*t) + ' mm' }, { k: '筒身外贴面周长', v: fmt(Math.PI*(s.L+2*t)) + ' mm' }],
    'fefco-0202': [{ k: '名义搭接量', v: featureValues.flapOverlap + ' mm' }, { k: '摇盖深', v: fmt(slottedCaseDimensions('0202', s.L, s.W, s.H, t, s.parameterValues).outerDepth) + ' mm' }],
    'fefco-0204': [{ k: '外摇盖 / 内摇盖深', v: fmt(s.W / 2) + ' / ' + fmt(s.L / 2) + ' mm' }],
    'rigid-rope-handle': [{ k: '圆孔数量 / 孔径', v: `4 孔 / Ø${featureValues.holeDiameter} mm` }, { k: '孔距 / 距盒口', v: `${featureValues.holePitch} / ${featureValues.holeTopInset} mm` }, { k: '孔边最小侧料桥', v: fmt((s.L - featureValues.holePitch - featureValues.holeDiameter) / 2) + ' mm' }],
    rte: [{ k: '板宽序列', v: fmt(s.W + t) + '·' + fmt(s.L + t) + '·' + fmt(s.W + t) + '·' + fmt(s.L + 2 * t) }, { k: '盖深 / 插舌', v: fmt(s.W + t) + ' / ' + fmt(tkNow) }],
    ste: [{ k: '板宽序列', v: fmt(s.W + t) + '·' + fmt(s.L + t) + '·' + fmt(s.W + t) + '·' + fmt(s.L + 2 * t) }, { k: '盖深 / 插舌', v: fmt(s.W + t) + ' / ' + fmt(tkNow) }],
    mailer: [{ k: '侧墙宽', v: fmt(s.H + t) }, { k: '插舌深', v: fmt(Math.min(s.H * 0.7, 28)) }],
    'fefco-0200': [{ k: '端部', v: '上端开放 · 下端对口摇盖' }, { k: '下摇盖深', v: fmt(s.W / 2 + t) + ' mm' }],
    'fefco-0201': [{ k: '端部', v: '上下对口摇盖' }, { k: '外摇盖深', v: fmt(s.W / 2 + t) + ' mm' }],
    'fefco-0203': [{ k: '端部', v: '上下外摇盖全叠合' }, { k: '外摇盖深', v: fmt(s.W + 2 * t) + ' mm' }],
    'fefco-0409': [{ k: '五片板宽', v: fmt(s.H) + '·' + fmt(s.W) + '·' + fmt(s.H) + '·' + fmt(s.W) + '·' + fmt(s.H) }, { k: '端翼深度', v: fmt(s.glue) + ' mm' }],
    'fefco-0427': [{ k: '侧墙 / 内滚边', v: fmt(s.H + t) + ' / ' + fmt(s.H + t) }, { k: '锁舌深', v: fmt(s.glue) + ' mm' }],
    'corrugated-retail-display': [{ k: '展示状态', v: '开放式托盘' }, { k: '前挡高度', v: fmt(s.glue) + ' mm' }],
    'rigid-lid-base': [{ k: '盒盖内口', v: fmt(s.L + 2 * t + featureValues.lidClearance) + ' × ' + fmt(s.W + 2 * t + featureValues.lidClearance) }, { k: '盒盖墙高', v: fmt(s.glue) + ' mm' }],
    'rigid-drawer': [{ k: '套筒内截面', v: fmt(s.W + 2 * t + s.glue) + ' × ' + fmt(s.H + t + s.glue) }, { k: '配合间隙', v: fmt(s.glue) + ' mm' }],
    'rigid-book-magnetic': [{ k: '翻盖尺寸', v: fmt(s.L) + ' × ' + fmt(s.W) }, { k: '磁吸前襟', v: fmt(s.glue) + ' mm' }],
    'rigid-shoulder-neck': [{ k: '肩颈露出', v: fmt(s.glue) + ' mm' }, { k: '盒盖内口', v: fmt(s.L + 2 * t + 0.8) + ' × ' + fmt(s.W + 2 * t + 0.8) }],
    'rigid-collapsible': [{ k: '折叠角让位', v: fmt(s.glue) + ' mm' }, { k: '磁吸襟 / 角连接区', v: fmt(Math.max(24, s.H * 0.38)) + ' / ' + fmt(Math.min(45, Math.max(20, s.W * 0.25))) }],
    'fitment-divider': [{ k: '实际槽宽', v: fmt(Math.min(Math.max(t + s.glue, t), Math.max(1, Math.min(s.L, s.W) * 0.35))) + ' mm' }, { k: '槽深', v: fmt(s.H / 2) + ' mm · 上/下互补' }],
    'fitment-folded-insert': [{ k: '展开外廓', v: fmt(s.L + 2 * Math.max(s.H, s.glue)) + ' × ' + fmt(s.W + 2 * s.H) }, { k: '角耳宽', v: fmt(s.glue) + ' mm' }],
    'fitment-cushion': [{ k: '单件展开', v: fmt(s.L) + ' × ' + fmt(s.W + 2 * s.H) }, { k: '组件数量', v: '2 件相同 U 型端撑' }],
    lidbase: [{ k: '盖内放量', v: '+1.0 mm/边' }, { k: '盖高', v: fmt(Math.max(14, s.H * 0.45)) }],
    drawer: [{ k: '套筒放量', v: '+2~4 × t' }, { k: '筒深', v: fmt(s.L + 2) }],
    'auto-bottom': [{ k: '成型方式', v: '预粘 · 撑开成底' }, { k: '底片深度', v: fmt(Math.min(s.W - 1.2, Math.max(7, s.W * 0.55 + 2 * t))) + ' mm' }],
    'lock-bottom': [{ k: '闭合顺序', v: '① → ② → ③' }, { k: '底片深度', v: fmt(Math.min(s.W - 1.2, Math.max(7, s.W * 0.58 + 2 * t))) + ' mm' }],
    'open-sleeve': [{ k: '套筒深度', v: fmt(s.L) + ' mm' }, { k: '端部', v: '两端开口' }],
    pillow: [{ k: '单片展开宽', v: fmt(s.L + t) + ' mm' }, { k: '成型鼓高', v: fmt(s.W) + ' mm' }],
    cyl: [{ k: '直径 D', v: fmt(s.L) + ' mm' }, { k: '分段', v: '24 × ' + fmt(Math.PI * s.L / 24) + ' mm' }],
    hex: [{ k: '边长', v: fmt(s.W) + ' mm' }, { k: '外接圆径', v: fmt(2 * s.W / (2 * Math.sin(Math.PI / 6))) + ' mm' }]
  };
  return specTpl[s.tpl]||[];
}
