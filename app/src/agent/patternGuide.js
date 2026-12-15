export const patternGuide = {
  tool: 'box3d_pattern', unit: 'mm', angle: 'deg', output: '透明底 PNG。返回 layerImage 展开至 kind:image，另给 panelId、x、y、w、h。文字及不同工艺各用独立层。将本工具的输入作为 prepare.layers[].pattern 可直接建图。更新用 updates[].patch.pattern，保留尺寸、裁片及其他层。工程同时保存 PNG 和 v1 参数。',
  coordinates: '局部左上角为原点，右下为正。每条 paths 默认从图心 (x,y) 起算。t=j/steps，j=0…steps。副本 i=0…copies-1。',
  formula: '局部点=(dx,dy)*t + Σ (rx*cos(a),ry*sin(a))*(1+growth*s)，s=domain[0]+t*(domain[1]-domain[0])，a=360°*frequency*s+向量相位+整体phase+phaseStep*i。点乘 1+scaleStep*i 后顺时针旋转 turn*i 度，再平移到 (x+stepX*i,y+stepY*i)。',
  defaults: {version:1,seed:0,phase:0,domain:[0,1],dpi:450,mode:'line',width:.25,opacity:1,copies:1,steps:720,otherOffsets:0},
  modes: 'line 描线，fill 闭合填色，area 将首尾沿竖直方向连至相对路径原点的 baseY 封底，scatterMm 为 seed 控制的副本平移范围。dots 在每个采样点画直径 width 的圆。colors 按副本循环 #RRGGBB。vectors:[] 配合 dx/dy 可画直线。',
  limits: '画幅各 1–500 mm，72–600 dpi，最多 800 万像素、32 条路径、每条 8 个向量、360 副本、8192 步，总计 16 万点。画幅外裁切，图案不含字体、脚本或网络输入。',
  example: {w:60,h:60,paths:[{colors:['#B37538','#204943'],width:.22,copies:12,turn:5,steps:480,vectors:[{rx:21,ry:21,frequency:1},{rx:7,ry:7,frequency:-5}]}]}
};
