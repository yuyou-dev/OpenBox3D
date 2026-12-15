// View-only defaults. Never serialize into a material definition or document.
export const PBR_RIGS=[
 {id:'showcase',name:'纸白展示',exposure:1},
 {id:'studio',name:'中性影棚',exposure:1.08},
 {id:'white',name:'电商白棚',exposure:1.05},
 {id:'dark-craft',name:'深色工艺',exposure:1.14},
 {id:'warm',name:'暖调精品',exposure:1.04},
 {id:'cool-metal',name:'冷调金属',exposure:1.02},
];
export const pbrRigDefaults=id=>({rig:id,exposure:PBR_RIGS.find(r=>r.id===id).exposure,envRotation:0});

// Idle "held in hand" drift: incommensurate sines so the card never visibly loops.
// Angles in radians, y as a fraction of card height; amp 0 is the exact rest pose.
export function cardMotionPose(t,seed=0,amp=1){
 return {
  rx:.045*Math.sin(.73*t+1.7*seed)*amp,
  ry:(.085*Math.sin(.9*t+seed)+.022*Math.sin(2.3*t+3.1*seed))*amp,
  rz:.012*Math.sin(.55*t+.7*seed)*amp,
  y:.012*Math.sin(1.1*t+seed)*amp,
 };
}
// Frame-rate independent smoothing: fraction of the remaining gap closed in dt seconds.
export const frameEase=(rate,dt)=>1-Math.exp(-rate*dt);
// Converts a per-frame damping factor tuned at 60 fps to the actual frame time.
export const frameDamping=(perFrameAt60,dt)=>1-Math.pow(1-perFrameAt60,dt*60);
export const easeInOutCubic=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
