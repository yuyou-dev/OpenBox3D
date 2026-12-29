// 逐款复核范围和外部样例见 docs/rigid-case-review.md。旧工程的显示结果不能代替对应工法的纸件。
export const rigidHolds={
  'rigid-rope-handle':'旧稿只给出灰板上的四个圆孔。缺少面纸与内衬同位开孔、绳头补强及提拉核验。',
  'rigid-shoulder-neck':'旧稿只画外露肩颈，未计嵌入底盒的内颈高度。盖、底、颈需分别核纸并验证裱后套合。',
  'rigid-collapsible':'左右侧翼缺少独立裱纸和斜折桥。须核对内外两张主纸、侧翼与平收状态的叠厚。',
  'rigid-lid-window':'灰板圆窗尚未对应面纸让口、内翻和窗膜贴合区。无窗盖的整纸不能套用。',
  'rigid-book-window':'翻盖圆窗缺外裱与里纸双面套准、窗膜边界及铰缝避让。无窗书壳的整纸不能套用。',
  'rigid-drawer-pull-hole':'内抽端墙是完整圆孔。套筒半圆缺口样例不能确定孔口包边、补强和抽拉净空。',
  'rigid-drawer-ribbon':'内抽端墙是两个圆孔。单长槽样例不能确定穿带路径、孔口加固、结头净空和拉脱力。',
  'custom-heart-lid-base':'分段墙只作造型参考。心尖和凹口缺连续围条展开、放射修角及盖底全周试套。',
  'rigid-double-door':'缺双脊铰缝、门片里外裱纸和中缝对花基准。中心止挡与门片开合须联合复核。',
  'rigid-opposed-drawers':'双抽共用套筒。缺两端包口、中央隔断及止挡的配合数据，须复核双向行程与防脱。',
  'rigid-friction-hinged':'插锁舌与接收夹层缺裱后有效厚度、插入间隙与耐磨验证。磁吸前襟不能替代插锁。',
  'rigid-case-handle':'安装孔未绑定铰链、搭扣和提手的实物图号。缺铆接补强、裱纸避位与承重验证。',
  'rigid-octagonal':'八段墙缺拼角、接缝与转角修纸图。切角轮廓不足以验证裱后的全周套合。',
  'custom-moon-fan':'三维包纸只供观察。缺半圆弧墙、布桥及分仓的连续纸件与展开路径实测。'
};

export function rigidReviewNote(tpl,production){
  if(production?.fit)return '';
  if(rigidHolds[tpl])return rigidHolds[tpl];
  if(['rigid-lid-base','rigid-drawer','rigid-book-magnetic'].includes(tpl))
    return '旧稿保留原有分件或矩形毛坯坐标。请另建整纸工程，逐层核对读向与接缝。';
  return '';
}
