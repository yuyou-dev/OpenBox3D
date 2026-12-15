import React from 'react';
const colors={glue:'#087f83',receiver:'#326fc5','no-print':'#b87b18'};
export function ManufacturingOverlay({zones,k}){
 return <g data-testid="manufacturing-overlay" pointerEvents="none">{zones.map(z=><g key={`${z.jointId}:${z.id}`} data-manufacturing-zone={z.id}>
  <polygon points={z.pts.map(p=>p.join(',')).join(' ')} fill={colors[z.kind]||'#777'} fillOpacity={z.kind==='no-print'?.08:.18} stroke={colors[z.kind]||'#777'} strokeWidth={1.4} strokeDasharray={z.kind==='no-print'?'3 3':'7 3'} vectorEffect="non-scaling-stroke"/>
  {z.kind==='glue'&&<text x={z.pts.reduce((v,p)=>v+p[0],0)/z.pts.length} y={z.pts.reduce((v,p)=>v+p[1],0)/z.pts.length} textAnchor="middle" fontSize={10/k} fill="#08696d" stroke="#fff" strokeWidth={2/k} paintOrder="stroke">胶 · {z.side==='inside'?'内':'外'}</text>}
 </g>)}</g>;
}
