// Portable, versioned layout source. Lengths are mm, font sizes are pt.
// Rich text follows the supported subset of the ProseMirror JSON model.
const bad=message=>{throw Object.assign(new Error(message),{code:'INVALID_LAYOUT'});};
export const escapeHTML=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const finite=(n,min,max,label)=>{if(!Number.isFinite(n)||n<min||n>max)bad(`${label} 必须在 ${min}–${max} 之间`);};
const keys=(o,allowed)=>{if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!allowed.includes(k)))bad('排版数据包含未知字段');};
const color=c=>typeof c==='string'&&/^#[\da-f]{6}$/i.test(c);
const font=f=>typeof f==='string'&&/^[-\w ,\u4e00-\u9fff]{1,120}$/.test(f);
const dataImage=s=>typeof s==='string'&&s.length<=4000000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
const nodeTypes=['doc','paragraph','heading','text','hardBreak','bulletList','orderedList','listItem','table','tableRow','tableCell','tableHeader','horizontalRule'];
const childTypes={doc:['paragraph','heading','bulletList','orderedList','table','horizontalRule'],paragraph:['text','hardBreak'],heading:['text','hardBreak'],bulletList:['listItem'],orderedList:['listItem'],listItem:['paragraph','heading','bulletList','orderedList'],table:['tableRow'],tableRow:['tableCell','tableHeader'],tableCell:['paragraph','heading','bulletList','orderedList'],tableHeader:['paragraph','heading','bulletList','orderedList']};
export function validateRichText(root){
 let count=0,chars=0;
 function walk(n,depth){
  if(++count>12000||depth>32)bad('富文本结构过大');keys(n,['type','attrs','content','text','marks']);
  if(!nodeTypes.includes(n.type))bad(`暂不支持富文本节点：${n.type}`);
  if(n.type==='text'){if(typeof n.text!=='string'||!n.text.length)bad('文本不能为空');chars+=n.text.length;if(chars>100000)bad('文字超过 100000 字符');}
  else if(n.text!==undefined)bad('只有 text 节点可以包含 text');
  if(n.attrs){keys(n.attrs,['textAlign','level','start','colspan','rowspan','columnWidths','backgroundColor']);const a=n.attrs;
   if(a.textAlign!=null&&!['left','center','right','justify'].includes(a.textAlign))bad('对齐无效');
   if(a.level!==undefined)finite(a.level,1,3,'标题级别');if(a.start!==undefined)finite(a.start,1,10000,'列表编号');
   for(const k of ['colspan','rowspan'])if(a[k]!==undefined&&(!Number.isInteger(a[k])||a[k]<1||a[k]>20))bad('表格跨度无效');
   // Column widths, when present, are physical mm (never ProseMirror CSS px).
   if(a.columnWidths!=null){if(!Array.isArray(a.columnWidths)||a.columnWidths.length>20)bad('列宽无效');a.columnWidths.forEach(v=>finite(v,.5,500,'列宽 mm'));}
   if(a.backgroundColor!=null&&!color(a.backgroundColor))bad('单元格背景色无效');
  }
  if(n.marks){if(n.type!=='text'||!Array.isArray(n.marks)||n.marks.length>8)bad('文本标记无效');for(const mark of n.marks){keys(mark,['type','attrs']);if(!['bold','italic','underline','strike','superscript','subscript','textStyle'].includes(mark.type))bad(`不支持文本标记：${mark.type}`);if(mark.attrs){keys(mark.attrs,['color','fontSize','fontFamily']);if(mark.attrs.color!=null&&!color(mark.attrs.color))bad('文本颜色无效');if(mark.attrs.fontSize!=null)finite(mark.attrs.fontSize,.5,144,'字号 pt');if(mark.attrs.fontFamily!=null&&!font(mark.attrs.fontFamily))bad('字体无效');}}}
  if(n.content){if(!Array.isArray(n.content)||!childTypes[n.type])bad('节点不能包含子元素');for(const c of n.content){if(!childTypes[n.type].includes(c.type))bad(`${n.type} 不能包含 ${c.type}`);walk(c,depth+1);}}
  if(['doc','bulletList','orderedList','listItem','table','tableRow','tableCell','tableHeader'].includes(n.type)&&!n.content?.length)bad('结构节点缺少内容');
  if(n.type==='table'){if(n.content.length>100)bad('表格最多 100 行');const widths=n.content.map(row=>row.content.reduce((sum,c)=>sum+(c.attrs?.colspan||1),0));if(widths.some(w=>w>20))bad('表格最多 20 列');}
 }
 if(root?.type!=='doc')bad('富文本根节点必须是 doc');walk(root,0);return root;
}
export function validateSource(source){
 keys(source,['schema','schemaVersion','title','page','blocks']);
 if(source.schema!=='box3d-layout'||source.schemaVersion!==1)bad('需要 box3d-layout v1');
 if(typeof source.title!=='string'||source.title.length>200)bad('排版标题无效');
 const p=source.page;keys(p,['width','height','padding','fontFamily','fontSize','lineHeight','columns','gap','columnRatio']);
 finite(p.width,10,500,'画板宽 mm');finite(p.height,10,500,'画板高 mm');finite(p.padding,0,Math.min(p.width,p.height)/3,'内边距 mm');finite(p.fontSize,3,72,'字号 pt');finite(p.lineHeight,1,3,'行高');finite(p.gap,0,50,'间隔 mm');
 if(!font(p.fontFamily)||![1,2,3].includes(p.columns)||(p.width-p.padding*2-(p.columns-1)*p.gap)/p.columns<3)bad('字体或栏宽无效');
 if(p.columnRatio){if(!Array.isArray(p.columnRatio)||p.columnRatio.length!==p.columns)bad('栏宽比例无效');p.columnRatio.forEach(v=>finite(v,.5,3,'栏宽比例'));}
 if(!Array.isArray(source.blocks)||source.blocks.length>100)bad('内容块最多 100 个');
 const ids=new Set();for(const b of source.blocks){keys(b,['id','kind','title','span','rowSpan','content','shapes','height','src','alt']);
  if(!/^[a-zA-Z][\w-]{0,63}$/.test(b.id)||ids.has(b.id))bad('内容块 id 无效或重复');ids.add(b.id);
  if(typeof b.title!=='string'||b.title.length>120||!Number.isInteger(b.span)||b.span<1||b.span>p.columns)bad('内容块标题或跨栏无效');
  if(b.rowSpan!==undefined&&(!Number.isInteger(b.rowSpan)||b.rowSpan<1||b.rowSpan>3))bad('跨行无效');
  if(b.kind==='richtext')validateRichText(b.content);
  else if(b.kind==='image'){if(!dataImage(b.src)||typeof b.alt!=='string'||b.alt.length>200)bad('插图必须为内嵌 PNG/JPEG/WebP');finite(b.height,1,300,'插图高 mm');}
  else if(b.kind==='vector'){
   finite(b.height,1,300,'矢量区高 mm');if(!Array.isArray(b.shapes)||b.shapes.length>200)bad('矢量图形最多 200 个');
   for(const s of b.shapes){keys(s,['type','x','y','width','height','fill','stroke','strokeWidth','path']);if(!['rect','ellipse','path'].includes(s.type)||!(color(s.fill)||s.fill==='none')||!(color(s.stroke)||s.stroke==='none'))bad('矢量形状或颜色无效');for(const k of ['x','y'])finite(s[k],-500,500,k);for(const k of ['width','height'])finite(s[k],.01,500,k);finite(s.strokeWidth,0,20,'描边 mm');if(s.type==='path'&&(typeof s.path!=='string'||s.path.length>100000||!/^[MmLlHhVvCcSsQqTtAaZzEe0-9+.,\s-]+$/.test(s.path)))bad('矢量路径无效');}
  }else bad('内容块类型无效');
 }
 return source;
}
export function sourceKey(source){
 // Cache identity, not a signature or a proof of provider authenticity.
 const s=JSON.stringify(source);let a=2166136261,b=5381;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b,33)^s.charCodeAt(i);}return `${(a>>>0).toString(16)}-${(b>>>0).toString(16)}-${s.length}`;
}
export function richHTML(n){
 const a=n.attrs||{},content=(n.content||[]).map(richHTML).join('');
 if(n.type==='text'){let t=escapeHTML(n.text);for(const m of n.marks||[]){const tag={bold:'strong',italic:'em',underline:'u',strike:'s',superscript:'sup',subscript:'sub'}[m.type];if(tag)t=`<${tag}>${t}</${tag}>`;else{const v=m.attrs||{},style=[v.color&&`color:${v.color}`,v.fontSize&&`font-size:${v.fontSize}pt`,v.fontFamily&&`font-family:${v.fontFamily}`].filter(Boolean).join(';');t=`<span style="${escapeHTML(style)}">${t}</span>`;}}return t;}
 if(n.type==='doc')return content;if(n.type==='hardBreak')return '<br>';if(n.type==='horizontalRule')return '<hr>';
 const tag={paragraph:'p',heading:`h${a.level||2}`,bulletList:'ul',orderedList:'ol',listItem:'li',table:'table',tableRow:'tr',tableCell:'td',tableHeader:'th'}[n.type];
 const style=[a.textAlign&&`text-align:${a.textAlign}`,a.backgroundColor&&`background:${a.backgroundColor}`,a.columnWidths?.length&&`width:${a.columnWidths.reduce((v,w)=>v+w,0)}mm`].filter(Boolean).join(';');
 return `<${tag}${style?` style="${escapeHTML(style)}"`:''}${n.type==='orderedList'?` start="${a.start||1}"`:''}${['td','th'].includes(tag)?` colspan="${a.colspan||1}" rowspan="${a.rowspan||1}"`:''}>${content||(['p','td','th'].includes(tag)?'<br>':'')}</${tag}>`;
}
export function vectorHTML(block){return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="${block.height}mm"><g transform="scale(${96/25.4})">${block.shapes.map(s=>{const paint=`fill="${s.fill}" stroke="${s.stroke}" stroke-width="${s.strokeWidth}"`;return s.type==='rect'?`<rect x="${s.x}" y="${s.y}" width="${s.width}" height="${s.height}" ${paint}/>`:s.type==='ellipse'?`<ellipse cx="${s.x+s.width/2}" cy="${s.y+s.height/2}" rx="${s.width/2}" ry="${s.height/2}" ${paint}/>`:`<path transform="translate(${s.x} ${s.y})" d="${s.path}" ${paint}/>`;}).join('')}</g></svg>`;}
export const contentCSS=`*{box-sizing:border-box}p,h1,h2,h3,ul,ol{margin:0 0 .65em}p:last-child,ul:last-child,ol:last-child{margin-bottom:0}h1{font-size:1.8em;line-height:1.2;letter-spacing:.02em}h2{font-size:1.15em;line-height:1.35}h3{font-size:1em}ul,ol{padding-left:1.5em}li p{margin:0}table{border-collapse:collapse;width:100%;table-layout:fixed;font-size:inherit;margin:.3em 0}td,th{border:.2mm solid #aaa;padding:.6mm .9mm;vertical-align:top;overflow-wrap:anywhere}th{background:#f0f0ed;text-align:left;font-weight:600}td p,th p{margin:0}sup,sub{font-size:.7em}hr{border:0;border-top:.25mm solid #333;margin:1mm 0}img{max-width:100%;object-fit:contain}`;
export function layoutHTML(source,{selection='',proof=false,showOverflow=false}={}){
 validateSource(source);const p=source.page;
 const blocks=source.blocks.map(b=>`<section data-block="${b.id}" class="block ${selection===b.id?'selected':''}" style="grid-column:span ${b.span};grid-row:span ${b.rowSpan||1}">${b.kind==='richtext'?richHTML(b.content):b.kind==='image'?`<img alt="${escapeHTML(b.alt)}" src="${b.src}" style="display:block;width:100%;height:${b.height}mm">`:vectorHTML(b)}</section>`).join('');
 return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'none'; base-uri 'none'; form-action 'none'"><style>@page{size:${p.width}mm ${p.height}mm;margin:0}html,body{margin:0;padding:0;background:transparent}body{color:#111;font-family:${p.fontFamily};font-size:${p.fontSize}pt;line-height:${p.lineHeight};-webkit-print-color-adjust:exact;print-color-adjust:exact}${contentCSS}.page{width:${p.width}mm;height:${p.height}mm;padding:${p.padding}mm;position:relative;overflow:${showOverflow?'visible':'hidden'};${proof?'background:white;':''}}${showOverflow?`.page::after{content:'成品下边界';position:absolute;top:100%;left:0;right:0;border-top:.25mm dashed #bd3654;color:#a62040;font:2.2mm sans-serif;text-align:right;pointer-events:none}body{background:linear-gradient(to bottom,transparent ${p.height}mm,#fff0f3 ${p.height}mm)}`:''}.flow{display:grid;grid-template-columns:${p.columnRatio?p.columnRatio.map(v=>`minmax(0,${v}fr)`).join(' '):`repeat(${p.columns},minmax(0,1fr))`};grid-auto-flow:row dense;gap:${p.gap}mm;align-items:start}.block{min-width:0;overflow-wrap:anywhere;position:relative}.block.selected{outline:.25mm solid #ed225d;outline-offset:.6mm}@media print{.page{overflow:hidden}.page::after{display:none}body{background:transparent}.selected{outline:none!important}}</style></head><body><main class="page"><div class="flow">${blocks}</div></main></body></html>`;
}
