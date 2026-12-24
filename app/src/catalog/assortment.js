// Merchandising only. Templates, manufacturing limits and press eligibility have their own owners.
const style = (id, name, L, W, H, extra) => ({ id, name, box:{ L, W, H }, ...extra });
const whiteCards = ['sbs350','sbs400'];
const cartons = [
  style('classic','标准茶盒',80,40,120),
  style('tall','窄高香氛',56,36,155),
  style('square','近方点心',108,58,105)
];
export const ASSORTMENT = [
  {
    id:'carton', name:'经典六面盒', uses:['茶叶','香氛','点心','零售'], packing:'tuck', sampledMatIds:whiteCards,
    variants:[
      {tpl:'ste',name:'直插'}, {tpl:'rte',name:'反插'},
      {tpl:'carton-ste-window',name:'直插圆窗',window:true},
      {tpl:'carton-rte-window',name:'反插圆窗',window:true}
    ],
    styles:cartons, sizes:[[54,36,94],[80,40,120],[140,75,205]],
    avoid:'插舌、糊口、折边和窗口周边。圆窗未含贴膜参数',
    assembly:['纵向糊盒','撑开管身','防尘翼内折，插底','装填并插顶'],
    exclude:'无内包的散装品、未验证承重或要求自动封口'
  },
  {
    id:'sleeve', name:'卡纸套筒', uses:['咖啡','腰封','内盒'], packing:'wrap', sampledMatIds:whiteCards,
    variants:[{tpl:'open-sleeve',name:'两端开口'}],
    styles:[style('full','全包',160,100,38),style('band','窄腰封',52,100,38,{support:true})],
    sizes:[[38,55,22],[160,100,38],[240,155,68]],
    avoid:'纵向糊口和开口边。L 沿套入方向，W/H 为截面内尺寸',
    assembly:['按内盒或产品外尺寸核对滑动余量','压折四侧并粘合纵缝','套入支撑物，试滑与防脱'],
    exclude:'无支撑或需要独立封闭承载'
  },
  {
    id:'slide', name:'卡纸抽屉盒', uses:['礼赠','抽拉','文创'], packing:'slide', sampledMatIds:whiteCards, opening:{label:'抽出',initial:15},
    variants:[{tpl:'drawer',name:'内托与外套'}], styles:[style('gift','横向抽拉',180,100,40)],
    sizes:[[95,65,25],[180,100,40],[245,148,52]],
    avoid:'外套糊口、内托角耳、抽拉摩擦带。L 沿抽出方向',
    assembly:['糊合内托角耳','粘外套','沿 L 试装并查抽拉余量'],
    exclude:'需要止挡、重载或专用内衬'
  },
  {
    id:'cover', name:'卡纸天地盖', uses:['礼赠','点心','收藏'], packing:'lift', sampledMatIds:whiteCards, opening:{label:'移盖',initial:0},
    variants:[{tpl:'lidbase',name:'独立盖底'}], styles:[style('gift','横向礼盒',180,120,45)],
    sizes:[[88,70,26],[180,120,45],[240,165,60]],
    avoid:'盖底独立裁件、角耳和套合带，图案不要跨件对齐细线',
    assembly:['底盒四角粘合','盖件独立粘合','套合后复核四边余量'],
    exclude:'灰板裱纸、多件精装或专用内托'
  }
];
export const CANDIDATES = ['lock-bottom','auto-bottom','carton-seal-end'];
export const featuredIds = ASSORTMENT.flatMap(g=>g.variants.map(v=>v.tpl));
export const primaryTemplate = featuredIds[0];
export const assortmentOf = tpl => ASSORTMENT.find(g=>g.variants.some(v=>v.tpl===tpl));
export function checkOpening(tpl,opening,fold=100) {
  if (opening===undefined) return;
  if (!assortmentOf(tpl)?.opening) throw Error(`盒型 ${tpl} 不支持开合展示`);
  if (fold!==100) throw Error('请先成型（fold=100），再调整 opening');
}
export const selectionStatus = tpl => assortmentOf(tpl) ? 'featured' : CANDIDATES.includes(tpl) ? 'candidate' : 'available';
export function styleOf(tpl, id) {
  const group=assortmentOf(tpl);
  if (id==null) return group?.styles[0];
  const preset=group?.styles.find(s=>s.id===id);
  if (!preset) throw Error(`盒型 ${tpl} 不支持款式 ${id}`);
  return preset;
}

// The fit check uses actual supplied external dimensions. No load rating is inferred.
export function fitIssue(tpl, preset, box, support) {
  if (assortmentOf(tpl)?.packing !== 'wrap') return '';
  if (preset?.support && !support) return '窄腰封须提供支撑物外尺寸 supportMm，依次为轴向长度、宽、高';
  if (box.glue >= box.W || box.L <= 8) return '糊口超过粘合面或没有有效粘合长度';
  if (!support) return '';
  if (!Array.isArray(support) || support.length!==3 || !support.every(x=>Number.isFinite(x)&&x>0)) return '请填写支撑物的三项正数外尺寸';
  const [l,w,h]=support;
  if (box.W<=w || box.H<=h) return '截面没有正套合余量，请增大 W 或 H';
  if (preset?.support && box.L>=l) return '腰封轴向长度必须小于支撑物长度';
  if (!preset?.support && box.L<l) return '全包长度小于支撑物长度';
  return '';
}

export function sleeveFitOf(tpl, styleId, supportMm) {
  const preset=styleOf(tpl,styleId);
  if (!supportMm && !preset?.support) return undefined;
  if (!supportMm) throw Error('窄腰封须提供支撑物外尺寸 supportMm');
  if (assortmentOf(tpl)?.packing!=='wrap') throw Error('仅套筒可设置支撑物外尺寸');
  return {styleId:preset.id,supportMm};
}

export function sleeveFitIssue({tpl,sleeveFit,...box}) {
  if (!sleeveFit) return '';
  return fitIssue(tpl,styleOf(tpl,sleeveFit.styleId),box,sleeveFit.supportMm);
}

export function recommendStyles(needs={}) {
  const {productMm,weightG,packing,printerTemplates,use,requiresLoadTest,window}=needs;
  const result=[];
  const loadUnknown = weightG>0 && needs.maxSupportedG==null;
  for(const g of ASSORTMENT) {
    if (packing && packing!==g.packing || requiresLoadTest || loadUnknown || weightG>needs.maxSupportedG) continue;
    const variants=g.variants.filter(v=>(!printerTemplates||printerTemplates.includes(v.tpl))&&(window==null||!!v.window===window));
    if (!variants.length) continue;
    if (use && !g.uses.some(item=>use.includes(item))) continue;
    const styles=g.styles.filter(p=>{
      if (g.packing==='wrap') return !!productMm && !fitIssue(variants[0].tpl,p,{...p.box,glue:14},productMm);
      return !productMm || [p.box.L,p.box.W,p.box.H].every((v,i)=>v>productMm[i]);
    });
    if (productMm && g.packing!=='wrap') {
      const volume=({box:b})=>b.L*b.W*b.H;
      styles.sort((a,b)=>volume(a)-volume(b));
    }
    if(styles.length) result.push({name:g.name,uses:g.uses,packing:g.packing,variants,styles});
  }

  if (result.length) return {matches:result,loadRating:'unknown',physical:'unverified'};
  return {matches:[],alternative:{tpl:primaryTemplate,style:styleOf(primaryTemplate),scope:'仅供简化外观评审，未匹配实装条件'},
    question:loadUnknown?'当前产品重量对应的印厂核定承载上限是多少？':(packing==='wrap'||ASSORTMENT.some(g=>g.packing==='wrap'&&g.uses.includes(use)))&&!productMm?'支撑物的实测外尺寸是多少？':undefined,
    designerBrief:{...needs,reason:'没有已覆盖全部条件的款式',verify:['实测内外尺寸与余量','纸厚与承重','封装设备与组装顺序','白样试装']}};
}

export const featuredSummary = () => ASSORTMENT.map(({name,uses,packing,variants,styles})=>({name,uses,packing,variants,styles}));
