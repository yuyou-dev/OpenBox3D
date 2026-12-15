import {validateSource,sourceKey,escapeHTML} from './source.mjs';
const bad=message=>{throw Object.assign(new Error(message),{code:'INVALID_LAYOUT_SNAPSHOT'});};
const tags=new Set(['g','defs','path','clipPath','symbol','use','rect','image','mask','filter','feColorMatrix']);
const attrs=new Set(['id','d','fill','fill-rule','fill-opacity','stroke','stroke-width','stroke-opacity','stroke-linecap','stroke-linejoin','stroke-miterlimit','stroke-dasharray','stroke-dashoffset','opacity','transform','clip-path','clip-rule','x','y','width','height','viewBox','overflow','href','preserveAspectRatio','mask','filter','color-interpolation-filters','values']);
const numbers=/^[-+\d.eE,\s]+$/;
export function validateSnapshot(snapshot,source){
 if(!snapshot||snapshot.schemaVersion!==1||snapshot.sourceKey!==sourceKey(source))bad('矢量副本与排版源数据不一致，请重新生成');
 if(!Array.isArray(snapshot.viewBox)||snapshot.viewBox.length!==4||snapshot.viewBox.some(v=>!Number.isFinite(v))||snapshot.viewBox[2]<=0||snapshot.viewBox[3]<=0)bad('矢量 viewBox 无效');
 const ids=new Set(),references=[],uses=[];let count=0;
 function walk(n,depth){if(++count>50000||depth>32||!tags.has(n.tag)||!n.attrs||typeof n.attrs!=='object'||Array.isArray(n.attrs)||!Array.isArray(n.children)||Object.keys(n).some(k=>!['tag','attrs','children'].includes(k)))bad('矢量树无效或过大');
  for(const [key,value] of Object.entries(n.attrs)){if(!attrs.has(key)||typeof value!=='string'||value.length>(key==='href'?4000000:500000))bad('不支持的矢量属性');
   if(key==='id'){if(!/^[a-zA-Z][\w-]{0,95}$/.test(value)||ids.has(value))bad('矢量 ID 重复或无效');ids.add(value);}
   else if(key==='href'){if(/^#[a-zA-Z][\w-]{0,95}$/.test(value)){references.push(value.slice(1));if(n.tag==='use')uses.push(n);}else if(!(n.tag==='image'&&value.length<=4000000&&/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value)))bad('禁止外部矢量引用');}
   else if(['clip-path','mask','filter'].includes(key)){if(!/^url\(#[a-zA-Z][\w-]{0,95}\)$/.test(value))bad('蒙版或滤镜引用无效');references.push(value.slice(5,-1));}
   else if(key==='d'){if(!/^[MmLlHhVvCcSsQqTtAaZzEe0-9+.,\s-]*$/.test(value))bad('路径无效');}
   else if(key==='transform'){if(!/^(?:(?:matrix|translate|scale|rotate|skewX|skewY)\([-+\d.eE,\s]+\)\s*)+$/.test(value))bad('矢量矩阵无效');}
   else if(key==='fill'||key==='stroke'){if(!/^(none|#[\da-fA-F]{3,8}|rgb\([\d.% ,]+\))$/.test(value))bad('矢量颜色无效');}
   else if(key==='fill-rule'||key==='clip-rule'){if(!['evenodd','nonzero'].includes(value))bad('路径规则无效');}
   else if(key==='overflow'){if(!['visible','hidden'].includes(value))bad('overflow 无效');}
   else if(key==='stroke-linecap'){if(!['butt','round','square'].includes(value))bad('线端无效');}
   else if(key==='stroke-linejoin'){if(!['miter','round','bevel'].includes(value))bad('线角无效');}
   else if(key==='preserveAspectRatio'){if(!['none','xMidYMid meet'].includes(value))bad('比例设置无效');}
   else if(key==='color-interpolation-filters'){if(!['sRGB','linearRGB'].includes(value))bad('滤镜色彩空间无效');}
   else if(key==='values'){if(n.tag!=='feColorMatrix'||!numbers.test(value)||value.trim().split(/[\s,]+/).length!==20)bad('颜色矩阵无效');}
   else if(['x','y','width','height'].includes(key)){if(!/^[-+\d.eE]+%?$/.test(value)||!Number.isFinite(parseFloat(value)))bad('矢量长度无效');}
   else if(!numbers.test(value))bad('矢量数值无效');
  }for(const c of n.children)walk(c,depth+1);
 }
 if(!Array.isArray(snapshot.elements))bad('矢量内容缺失');snapshot.elements.forEach(n=>walk(n,0));
 if(references.some(id=>!ids.has(id)))bad('矢量引用不存在');
 // Cairo emits glyph uses only. Reject recursive/expanding use graphs on import.
 const symbols=new Map();function collect(n){if(n.attrs.id)symbols.set(n.attrs.id,n);n.children.forEach(collect);}snapshot.elements.forEach(collect);
 const simple=n=>['symbol','g','path','image'].includes(n.tag)&&n.children.every(simple);
 for(const u of uses){if(!simple(symbols.get(u.attrs.href.slice(1))))bad('use 只允许引用不含 use 的字形或图片');}
 const edges=new Map();for(const [id,n] of symbols){const targets=new Set();function scan(node){for(const key of ['clip-path','mask','filter'])if(node.attrs[key])targets.add(node.attrs[key].slice(5,-1));if(node.attrs.href?.startsWith('#'))targets.add(node.attrs.href.slice(1));node.children.forEach(scan);}scan(n);edges.set(id,targets);}
 const visited=new Set();function acyclic(id,stack=new Set()){if(stack.has(id))bad('矢量引用不能循环');if(visited.has(id))return;const next=new Set([...stack,id]);for(const child of edges.get(id)||[])acyclic(child,next);visited.add(id);}symbols.forEach((_,id)=>acyclic(id));
 if(!snapshot.diagnostics||!Array.isArray(snapshot.diagnostics.overflow)||snapshot.diagnostics.overflow.some(id=>!source.blocks.some(b=>b.id===id)))bad('排版检查结果无效');
 return snapshot;
}
export function validateLayout(layout){validateSource(layout?.source);validateSnapshot(layout.snapshot,layout.source);return layout;}
export function renderSnapshot(layout,id,width,height){
 const prefix=`layout-${id}-`;
 function render(n){const attributes=Object.entries(n.attrs).map(([k,v])=>{if(k==='id')v=prefix+v;else if(k==='href'&&v[0]==='#')v='#'+prefix+v.slice(1);else if(['clip-path','mask','filter'].includes(k))v=`url(#${prefix}${v.slice(5,-1)})`;return ` ${k}="${escapeHTML(v)}"`;}).join('');return `<${n.tag}${attributes}>${n.children.map(render).join('')}</${n.tag}>`;}
 return `<svg width="${width}" height="${height}" viewBox="${layout.snapshot.viewBox.join(' ')}" preserveAspectRatio="none" overflow="hidden">${layout.snapshot.elements.map(render).join('')}</svg>`;
}
