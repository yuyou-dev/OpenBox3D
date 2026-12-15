// 起样材料，mm。几何中的单层包覆量包含面纸与胶。
export const MOON_FAN_PROFILE = Object.freeze({
  paperMm: 0.16, glueMm: 0.04, turnInMm: 8,
  clothMm: 0.22, clothGlueMm: 0.04, freeAnchorBelowRimMm: 1,
  bridgeSlackMm: 0.6, wallEndClearanceMm: 0.15
});

export function moonFanDimensionSpec({H}, {moonFanDimensionMode, hingeGap, meetingGap}) {
  const {paperMm, glueMm} = MOON_FAN_PROFILE;
  const coverMm = paperMm + glueMm;
  const finished = moonFanDimensionMode === 1;
  // 每个开口的两侧都包纸，预留同样的净隙需要在板芯间让出两层。
  const allowance = finished ? coverMm : 0;
  return {
    finished, coverMm, boardFloorMm: allowance, boardTopMm: H - allowance,
    boardHingeGapMm: hingeGap + 2 * allowance,
    boardMeetingGapMm: meetingGap + 2 * allowance
  };
}

// 由扇匣裱纸原有的直边等距偏移求交，心形礼盒也使用同一轮廓算法。
export function offsetMoonFanContour(poly,d){
 return poly.map((p,i)=>{const a=poly[(i+poly.length-1)%poly.length],b=poly[(i+1)%poly.length],u=[p[0]-a[0],p[1]-a[1]],v=[b[0]-p[0],b[1]-p[1]],lu=Math.hypot(...u),lv=Math.hypot(...v),n=[-u[1]/lu,u[0]/lu],m=[-v[1]/lv,v[0]/lv],den=1+n[0]*m[0]+n[1]*m[1];if(den<.01)throw Error('裱纸转角过尖');return[p[0]+d*(n[0]+m[0])/den,p[1]+d*(n[1]+m[1])/den];});
}
