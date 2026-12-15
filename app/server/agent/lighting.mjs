import {z} from 'zod';
import {MAX_LIGHT_INTENSITY,SCENE_PRESETS} from '../../src/render3d/rig.js';

const range=(min,max)=>z.number().min(min).max(max);
const color=z.string().regex(/^#[a-f0-9]{6}$/i);
const angle=range(-180,180),point=z.array(z.number()).length(3);
const area=z.strictObject({
  position:point,target:point,areaWidth:range(1,300),areaHeight:range(1,300),
  intensity:range(0,MAX_LIGHT_INTENSITY.area),color:color.optional(),roll:angle.optional()
}).refine(l=>l.position.some((v,i)=>v!==l.target[i]),'灯位和目标不能相同');
const box=z.strictObject({
  azimuth:angle,elevation:range(-10,89),distance:z.number().min(20).lt(60).optional().describe('灯箱中心须在半径 60 的穹顶内'),
  w:range(1,200),h:range(1,200),energy:range(0,40),tint:color.optional()
});
const lighting=z.strictObject({
  key:z.strictObject({azimuth:angle,elevation:range(5,90),distance:range(50,2000),intensity:range(0,MAX_LIGHT_INTENSITY.directional),color}).partial().optional(),
  exposure:range(.6,1.8).optional(),softness:range(0,30).optional(),
  rotation:angle.optional(),environmentIntensity:range(0,2).optional(),
  areas:z.array(area).max(16).optional().describe('替换矩形面光组，位置、目标、宽高用场景毫米。传 [] 清空'),
  softboxes:z.array(box).max(16).optional().describe('替换 procedural 反射环境的灯箱。energy=0 是黑卡，尺寸与距离用穹顶单位')
});
export const sceneFields={
  scenePresetId:z.enum(SCENE_PRESETS.map(p=>p.id)).optional(),
  background:color.optional().describe('背景底色，不覆盖实体布景'),
  lighting:lighting.optional().describe('基于所选影棚或工程场景调光。key 为投影主光，角度用度。prepare 可保存，陈列与微距仅本次生效')
};
export const sceneOptions=z.object(sceneFields);
