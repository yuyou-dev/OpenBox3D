// 只读屏幕辅助线：复用源路径，不增宽真实刀缝、不写入图集与导出。
import React,{memo} from 'react';

const ink={cut:'#C8102E',crease:'#2E7D46'},strokeStyle={vectorEffect:'non-scaling-stroke'};
function Line({d,type,halo}){
 if(!d)return null;
 return <>{halo&&<path d={d} fill="none" stroke="#fff" strokeOpacity={0.85} strokeWidth={4.5} style={strokeStyle}/>}
  <path data-dieline-type={type} d={d} fill="none" stroke={ink[type]} strokeWidth={type==='cut'?2:1.6} strokeDasharray={type==='crease'?'6 4':undefined} style={strokeStyle}/></>;
}
export const DielineOverlay=memo(function DielineOverlay({g,sourceG,layout,mode='all',halo=false}){
 if(mode==='none')return null;
 const cut=mode!=='crease',crease=mode!=='cut';
 return <g data-testid="dieline-overlay" pointerEvents="none" aria-hidden="true">
  {crease&&<Line d={g.creasePath} type="crease" halo={halo}/>}
  {cut&&<Line d={g.cutPath} type="cut" halo={halo}/>}
  {layout&&sourceG.panels.map(panel=>{
   const m=layout.maps.get(panel.panelId);if(!m)return null;
   return <g key={panel.panelId} transform={`translate(${m.target.join(' ')}) rotate(${m.angle}) translate(${-m.source[0]} ${-m.source[1]})`}>
    <g clipPath={`url(#source-panel-${panel.panelId})`}>
     {crease&&<Line d={sourceG.creasePath} type="crease" halo={halo}/>}
     {cut&&<Line d={sourceG.cutPath} type="cut" halo={halo}/>}
    </g>
   </g>;
  })}
 </g>;
});
