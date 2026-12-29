// 盒型参数契约：界面展示的名称、语义与可编辑范围必须由盒型自身定义。
// L/W/H 只是旧工程的存储键，不代表所有盒型都拥有相同的“长宽高”含义。
import { initialFeatureValuesOf, featureSpecsOf, featureValuesOf } from './featureParameters.js';
import { EXPANSION_ENTRIES } from './expansionRegistry.js';
import { SPECIALTY_ENTRIES } from './specialtyRegistry.js';
import { contractParameterSpec } from '../parametric/runtime.js';
const DEFAULTS = { L: 80, W: 40, H: 120, glue: 14 };
const n = (key, label, meaning, role, minimum, maximum = 600, step = 0.1, defaultValue = DEFAULTS[key]) => ({ key, label, meaning, role, unit: 'mm', default: defaultValue, minimum, maximum, step });

export const BOX_PARAMETER_SPECS = {
  ...Object.fromEntries(SPECIALTY_ENTRIES.map(e=>[e.id,e.parameters])),
  ...Object.fromEntries(EXPANSION_ENTRIES.map(e=>[e.id,e.parameters])),
  'fefco-0202': {
    title: '搭接开槽箱成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '箱内长 L', '成箱后沿主展示面的内部净长', 'inside-dimension', 80, 1200, 1, 250), n('W', '箱内宽 W', '对向外摇盖跨越方向的内部净宽', 'inside-dimension', 60, 1000, 1, 180), n('H', '箱内高 H', '上下压线之间的内部净高', 'inside-dimension', 60, 1000, 1, 150)],
    construction: [n('glue', '制造接头', '箱身纵向连接片的展开宽度', 'manufacturing', 25, 80, 1, 35)]
  },
  'fefco-0204': {
    title: '内外摇盖对口箱成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '箱内长 L', '内摇盖跨越方向的内部净长；内摇盖名义深度为 L/2', 'inside-dimension', 80, 1200, 1, 250), n('W', '箱内宽 W', '外摇盖跨越方向的内部净宽；外摇盖名义深度为 W/2', 'inside-dimension', 60, 1000, 1, 180), n('H', '箱内高 H', '上下压线之间的内部净高', 'inside-dimension', 60, 1000, 1, 150)],
    construction: [n('glue', '制造接头', '箱身纵向连接片的展开宽度', 'manufacturing', 25, 80, 1, 35)]
  },
  'rigid-rope-handle': {
    title: '穿绳提手礼盒成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '穿绳侧墙内宽 L', '前后长侧墙方向的内部净宽，孔对在此方向居中', 'inside-dimension', 100, 600, 1, 220), n('W', '底盒内深 W', '两片穿绳侧墙之间的内部净深', 'inside-dimension', 60, 450, 1, 140), n('H', '底盒墙高 H', '底板至盒口的内部高度', 'inside-dimension', 70, 300, 1, 140)],
    construction: [n('glue', '盒盖墙高', '上盖侧墙高度；孔位须避开上盖覆盖区', 'manufacturing', 15, 80, 1, 25)]
  },
  rte: {
    title: '管式盒内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '正面内宽 L', '成盒后正面方向的净宽', 'inside-dimension', 20), n('W', '侧面内深 W', '成盒后侧面方向的净深', 'inside-dimension', 15), n('H', '盒身内高 H', '顶底压痕之间的净高', 'inside-dimension', 15)],
    construction: [n('glue', '纵向糊口', '管身纵向粘合片宽度', 'manufacturing', 8, 30)]
  },
  ste: {
    title: '管式盒内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '正面内宽 L', '成盒后正面方向的净宽', 'inside-dimension', 20), n('W', '侧面内深 W', '成盒后侧面方向的净深', 'inside-dimension', 15), n('H', '盒身内高 H', '顶底压痕之间的净高', 'inside-dimension', 15)],
    construction: [n('glue', '纵向糊口', '管身纵向粘合片宽度', 'manufacturing', 8, 30)]
  },
  mailer: {
    title: '邮寄盒成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '底面内宽 L', '左右侧墙之间的底面净宽', 'inside-dimension', 30), n('W', '底面内深 W', '前后侧墙之间的底面净深', 'inside-dimension', 30), n('H', '侧墙内高 H', '盒底至盒口的净高', 'inside-dimension', 10, 300)],
    construction: []
  },
  'fefco-0200': {
    title: '半开槽箱成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '箱内长 L', '成箱后较长方向的净尺寸', 'inside-dimension', 80, 1200, 1, 250), n('W', '箱内宽 W', '与摇盖深度对应的净尺寸', 'inside-dimension', 60, 1000, 1, 180), n('H', '箱内高 H', '开口端至封底端的净高', 'inside-dimension', 60, 1000, 1, 150)],
    construction: [n('glue', '制造接头', '箱身纵向粘合、钉合或胶带接头的展开宽度', 'manufacturing', 25, 80, 1, 35)]
  },
  'fefco-0201': {
    title: '普通开槽箱成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '箱内长 L', '成箱后较长方向的净尺寸', 'inside-dimension', 80, 1200, 1, 250), n('W', '箱内宽 W', '上下外摇盖对口方向的净尺寸', 'inside-dimension', 60, 1000, 1, 180), n('H', '箱内高 H', '上下压线之间的净高', 'inside-dimension', 60, 1000, 1, 150)],
    construction: [n('glue', '制造接头', '箱身纵向粘合、钉合或胶带接头的展开宽度', 'manufacturing', 25, 80, 1, 35)]
  },
  'fefco-0203': {
    title: '全叠盖开槽箱成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '箱内长 L', '成箱后较长方向的净尺寸', 'inside-dimension', 80, 1200, 1, 220), n('W', '箱内宽 W', '外摇盖完整跨越的净尺寸', 'inside-dimension', 60, 1000, 1, 130), n('H', '箱内高 H', '上下压线之间的净高', 'inside-dimension', 60, 1000, 1, 140)],
    construction: [n('glue', '制造接头', '箱身纵向粘合、钉合或胶带接头的展开宽度', 'manufacturing', 25, 80, 1, 35)]
  },
  'fefco-0409': {
    title: '五片式包裹箱成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '包裹内长 L', '沿长条产品轴向的净长度', 'inside-dimension', 120, 1600, 1, 350), n('W', '产品内宽 W', '包裹截面的较宽净尺寸', 'inside-dimension', 60, 1000, 1, 200), n('H', '产品内高 H', '包裹截面的厚度净尺寸', 'inside-dimension', 10, 400, 1, 50)],
    construction: [n('glue', '端部封口翼深', '轴向两端通用封口翼片的展开深度', 'manufacturing', 20, 200, 1, 40)]
  },
  'fefco-0427': {
    title: '滚边邮寄盒成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '底面内宽 L', '左右滚折侧墙之间的底面净宽', 'inside-dimension', 80, 800, 1, 240), n('W', '底面内深 W', '前后侧墙之间的底面净深', 'inside-dimension', 60, 600, 1, 180), n('H', '滚折侧墙内高 H', '盒底至盒口的净高', 'inside-dimension', 20, 250, 1, 60)],
    construction: [n('glue', '前盖锁舌深度', '铰链盖前沿锁舌的展开深度；槽长和位置由此盒型规则派生', 'feature', 12, 60, 1, 24)]
  },
  'corrugated-retail-display': {
    title: '展示托盘成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '陈列内宽 L', '左右侧墙之间的陈列净宽', 'inside-dimension', 100, 1000, 1, 300), n('W', '托盘内深 W', '前挡至背板之间的陈列净深', 'inside-dimension', 80, 800, 1, 220), n('H', '背板高度 H', '底面至展示背板顶端的成型高度', 'outside-dimension', 60, 600, 1, 180)],
    construction: [n('glue', '前挡高度', '展示状态下前挡板的成型高度', 'feature', 15, 180, 1, 45)]
  },
  'rigid-lid-base': {
    title: '精装天地盖成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '底盒内宽 L', '底盒左右内壁之间的净宽', 'inside-dimension', 60, 600, 1, 200), n('W', '底盒内深 W', '底盒前后内壁之间的净深', 'inside-dimension', 50, 500, 1, 150), n('H', '底盒墙高 H', '底板至底盒墙顶的内部高度', 'inside-dimension', 20, 200, 1, 80)],
    construction: [n('glue', '盒盖墙高', '从盖内顶面到盖口的净高', 'manufacturing', 18, 120, 1, 35)]
  },
  'rigid-drawer': {
    title: '精装抽屉内盒尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '抽拉内长 L', '抽屉沿进出方向的内部净长', 'inside-dimension', 80, 600, 0.1, 152.4), n('W', '抽屉内宽 W', '抽屉横向内部净宽', 'inside-dimension', 50, 400, 0.1, 101.6), n('H', '抽屉墙高 H', '内托墙板的内部高度', 'inside-dimension', 20, 160, 0.1, 50.8)],
    construction: [n('glue', '套筒配合间隙', '外套内腔相对抽屉盒胚外尺寸的单套配合放量', 'feature', 0.5, 4, 0.1, 1.6)]
  },
  'rigid-book-magnetic': {
    title: '书型磁吸盒成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '盒腔内宽 L', '书型盒左右内壁之间的净宽', 'inside-dimension', 80, 600, 0.1, 152.4), n('W', '盒腔内深 W', '书脊墙至前墙的净深', 'inside-dimension', 60, 450, 0.1, 101.6), n('H', '盒腔内高 H', '盒底至盒口的净高', 'inside-dimension', 20, 180, 0.1, 50.8)],
    construction: [n('glue', '磁吸前襟宽', '翻盖前端覆盖前墙的磁吸襟板宽度', 'feature', 18, 80, 1, 28)]
  },
  'rigid-shoulder-neck': {
    title: '肩颈天地盖成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '底盒内宽 L', '底盒左右内壁之间的净宽', 'inside-dimension', 60, 500, 1, 150), n('W', '底盒内深 W', '底盒前后内壁之间的净深', 'inside-dimension', 50, 400, 1, 100), n('H', '底盒墙高 H', '底板至底盒肩位的内部高度', 'inside-dimension', 25, 180, 1, 50)],
    construction: [n('glue', '肩颈露出高度', '内颈高出底盒肩位、在合盖后可见的高度', 'feature', 5, 40, 1, 12)]
  },
  'rigid-collapsible': {
    title: '可折叠精装盒成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '盒腔内宽 L', '平折盒撑开后的左右净宽', 'inside-dimension', 100, 700, 1, 220), n('W', '盒腔内深 W', '平折盒撑开后的前后净深', 'inside-dimension', 80, 500, 1, 160), n('H', '盒腔内高 H', '撑开后盒底至盒口的净高', 'inside-dimension', 30, 220, 1, 70)],
    construction: [n('glue', '折叠角让位', '左右墙板相对盒腔内深缩短的角部装配让位量', 'manufacturing', 1, 8, 0.5, 3)]
  },
  'fitment-divider': {
    title: '单组十字隔板制造尺寸 · mm', convention: 'manufacturing',
    dimensions: [n('L', '纵向隔板跨度 L', '沿主包装长度方向的隔板成品总长', 'manufacturing', 40, 1000, 1, 180), n('W', '横向隔板跨度 W', '沿主包装宽度方向的隔板成品总长', 'manufacturing', 40, 800, 1, 120), n('H', '隔板安装高度 H', '两片隔板从底部至顶部的共同成品高度', 'outside-dimension', 20, 400, 1, 70)],
    construction: [n('glue', '插槽装配余量', '在材料厚度 t 之外增加的槽宽放量；实际值须结合刀缝、楞向与压溃核定', 'feature', 0.1, 3, 0.1, 0.5)]
  },
  'fitment-folded-insert': {
    title: '围边卡纸内托成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '承托内宽 L', '左右围边之间横向承托区域的净宽', 'inside-dimension', 40, 600, 1, 160), n('W', '承托内深 W', '前后围边之间纵向承托区域的净深', 'inside-dimension', 30, 500, 1, 100), n('H', '围边高度 H', '底面至围边顶部的成型高度', 'inside-dimension', 10, 120, 1, 30)],
    construction: [n('glue', '角部粘接耳宽', '前后围边两端用于粘接侧墙的耳片展开宽度', 'manufacturing', 5, 40, 1, 16)]
  },
  'fitment-cushion': {
    title: '成对瓦楞 U 型端撑制造尺寸 · mm', convention: 'manufacturing',
    dimensions: [n('L', '端撑承托宽 L', '单个 U 型端撑横向承托面的制造宽度', 'manufacturing', 60, 1000, 1, 240), n('W', '端撑底面深 W', '单个 U 型端撑两条折线之间的底面深度', 'manufacturing', 30, 600, 1, 100), n('H', '缓冲翼高度 H', '两侧缓冲翼相对底面的折起高度', 'outside-dimension', 20, 300, 1, 60)],
    construction: []
  },
  lidbase: {
    title: '底盒内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '底盒内宽 L', '底盒左右方向净宽', 'inside-dimension', 20), n('W', '底盒内深 W', '底盒前后方向净深', 'inside-dimension', 15), n('H', '底盒墙高 H', '底盒墙板成型高度', 'inside-dimension', 15, 300)],
    construction: []
  },
  drawer: {
    title: '内盒尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '抽拉方向内长 L', '抽屉进出套筒方向的内长', 'inside-dimension', 20), n('W', '内盒净宽 W', '垂直抽拉方向的内盒净宽', 'inside-dimension', 15), n('H', '内盒墙高 H', '内盒托盘墙板高度', 'inside-dimension', 15, 300)],
    construction: []
  },
  'auto-bottom': {
    title: '自动底盒内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '正面内宽 L', '成盒后正面方向的净宽', 'inside-dimension', 20), n('W', '侧面内深 W', '自动底闭合后的净深', 'inside-dimension', 15), n('H', '盒身内高 H', '顶底压痕之间的净高', 'inside-dimension', 15)],
    construction: [n('glue', '纵向糊口', '管身纵向粘合片宽度', 'manufacturing', 8, 30)]
  },
  'lock-bottom': {
    title: '锁底盒内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '正面内宽 L', '成盒后正面方向的净宽', 'inside-dimension', 20), n('W', '侧面内深 W', '锁底扣合后的净深', 'inside-dimension', 15), n('H', '盒身内高 H', '顶底压痕之间的净高', 'inside-dimension', 15)],
    construction: [n('glue', '纵向糊口', '管身纵向粘合片宽度', 'manufacturing', 8, 30)]
  },
  'open-sleeve': {
    title: '套筒成品内尺寸 · mm', convention: 'inside',
    dimensions: [n('L', '套筒深度 L', '套筒两端开口之间的轴向净深', 'inside-dimension', 20), n('W', '截面内宽 W', '套筒主展示面方向的截面净宽', 'inside-dimension', 15), n('H', '截面内高 H', '套筒侧面方向的截面净高', 'inside-dimension', 15)],
    construction: [n('glue', '纵向糊口', '套筒纵向粘合片宽度', 'manufacturing', 8, 30)]
  },
  pillow: {
    title: '枕式盒混合尺寸 · mm', convention: 'mixed',
    dimensions: [n('L', '单片展开宽 L', '一片主曲面在平面刀版上的宽度', 'manufacturing', 20), n('W', '成型鼓高 W', '成型截面的目标最大外部鼓高', 'outside-dimension', 15), n('H', '轴向长度 H', '两端月牙之间的盒体长度', 'inside-dimension', 15)],
    construction: [n('glue', '纵向糊口', '两片曲面围合的粘合片宽度', 'manufacturing', 8, 30)]
  },
  cyl: {
    title: '24 棱近似圆筒基准尺寸 · mm', convention: 'manufacturing',
    dimensions: [n('L', '卷合基准直径 D', '展开周长按 πD 求解；当前并非严格内径或外径', 'manufacturing', 30), n('H', '筒身净高 H', '顶底盖压痕之间的筒身净高', 'inside-dimension', 15)],
    construction: []
  },
  hex: {
    title: '六边形筒盒制造尺寸 · mm', convention: 'manufacturing',
    dimensions: [n('W', '单面压线宽 A', '相邻纵向压痕之间的制造宽度，对应六边形边长', 'manufacturing', 15, 300), n('H', '筒身净高 H', '顶底盖压痕之间的筒身净高', 'inside-dimension', 15)],
    construction: []
  }
};

export function parameterSpecOf(tpl) {
  const spec = BOX_PARAMETER_SPECS[tpl];
  if (!spec) throw new Error(`盒型 ${tpl} 缺少独立参数契约`);
  return {...spec,dimensions:spec.dimensions.map(p=>contractParameterSpec(tpl,p)),construction:spec.construction.map(p=>contractParameterSpec(tpl,p))};
}

export function defaultParameterValuesOf(tpl) {
  const spec = parameterSpecOf(tpl);
  return { ...Object.fromEntries([...spec.dimensions, ...spec.construction].map(p => [p.key, p.default])), parameterValues: initialFeatureValuesOf(tpl) };
}

export function parameterSummaryOf(tpl, values) {
  const features=featureValuesOf({...values,tpl});
  const dimensions=parameterSpecOf(tpl).dimensions.map(p => `${p.label} ${values[p.key]}${p.unit}`);
  const details=featureSpecsOf(tpl).map(({key,label,unit})=>{
    const value=features[key];
    if (key==='moonFanDimensionMode') return label+' '+(value===0?'旧版灰板':'成品（含裱纸）');
    if (key==='wrapFinish') return '裱纸包边 '+(value?'显示':'隐藏');
    if (unit==='count') unit=key==='lidOpen' || key.endsWith('Percent')?'%':'';
    return `${label} ${value}${unit}`;
  });
  return [...dimensions,...details].join(' · ');
}
