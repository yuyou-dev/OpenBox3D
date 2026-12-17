import {useSyncExternalStore} from 'react';

// Keep language outside the project, undo stack, protocol and manufacturing data.
// The public edition initializes its preference before the first render.
let language = 'zh';
const listeners = new Set();
export const subscribeLanguage = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const snapshot = () => language;
export const useLanguage = () => useSyncExternalStore(subscribeLanguage, snapshot, snapshot);
export function setLanguage(next) {
  if (language === next || (next !== 'en' && next !== 'zh')) return;
  language = next;
  for (const fn of listeners) fn();
}
export const t = (zh, en) => language === 'en' ? en : zh;

// These maps only receive known UI labels. User text and layer names stay intact.
const templates = {
  '直插盒':'Straight tuck', '同向插口折叠彩盒':'Straight tuck',
  '反插盒':'Reverse tuck', '反向插口折叠彩盒':'Reverse tuck',
  '直插圆窗彩盒':'Straight tuck with round window', '反插圆窗彩盒':'Reverse tuck with round window',
  '独立卡纸套筒':'Open sleeve', '卡纸折叠抽屉盒':'Drawer box', '抽屉盒':'Drawer box',
  '卡纸折叠天地盖':'Lid and base', '天地盖':'Lid and base'
};
const stocks = {
  '薄铜版纸 200g':'Coated paper 200 gsm', '白卡 350g':'White card 350 gsm', '白卡 400g':'White card 400 gsm',
  '铜版纸 300g':'Coated paper 300 gsm', '牛皮纸 350g':'Kraft 350 gsm',
};
const studios = { 金属卡影棚:'Metallic Card Studio' };
const faces = {
  盒身:'Body',盒底:'Base',抽屉:'Drawer',整张展开图:'Entire sheet',未绑定:'Unassigned',
  正面:'Front',背面:'Back',右侧:'Right',左侧:'Left',顶面:'Top',底面:'Bottom',整版:'Sheet',
  侧面:'Side',外套:'Sleeve',底盒:'Base',盒盖:'Lid',内托:'Tray'
};
const finishes = {
  金银箔:'Gold and silver foil',击凸与击凹:'Emboss and deboss',局部亮面:'Spot gloss',
  夜光油墨:'Glow ink',温变油墨:'Thermochromic ink',彩稿:'Artwork',无:'None',普通印刷:'Print',烫金:'Gold foil',烫银:'Silver foil',亮面:'Gloss',
  压纹:'Relief',击凸:'Emboss',击凹:'Deboss','局部 UV':'Spot UV',镭射:'Holographic',
  纹理压印:'Textured relief',磨砂:'Matte',植绒:'Flock',蓄光:'Glow',温变:'Thermochromic'
};
const lookup = (labels, key) => language === 'en' && Object.hasOwn(labels, key) ? labels[key] : key;
export const templateLabel = key => lookup(templates, key);
export const stockLabel = key => lookup(stocks, key);
export const studioLabel = key => lookup(studios, key);
export const finishLabel = key => lookup(finishes, key);
export function faceLabel(key) {
  if (language === 'en' && typeof key === 'string' && key.includes(' · ')) {
    const parts = key.split(' · ');
    if (parts.every(part => Object.hasOwn(faces, part))) return parts.map(part => faces[part]).join(' · ');
  }
  if (language === 'en' && key?.length === 4) {
    const part = key.slice(0,2), face = key.slice(2);
    if (faces[part] && faces[face]) return faces[part] + ' · ' + faces[face];
  }
  return lookup(faces, key);
}
