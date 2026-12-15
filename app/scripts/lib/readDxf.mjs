// Independent readback for our R12 LINE / ARC output. Convert Y back to the
// sheet convention. Include cardinal extrema of arcs, even across 360 degrees.
export function readDxf(text) {
  const rows=text.trim().split(/\r?\n/), entities=[];
  let current,unit;
  for (let i=0;i<rows.length;i+=2) {
    const group=Number(rows[i]),value=rows[i+1];
    if (group===9 && value==='$INSUNITS') unit=Number(rows[i+3]);
    if (group===0) {
      current=value==='LINE'||value==='ARC'?{type:value}:null;
      if (current)entities.push(current);
    } else if(current) {
      if(group===8) current.layer=value;
      else current[group]=Number(value);
    }
  }
  if(unit!==4 || !entities.length || rows.at(-1)!=='EOF') throw Error('需要完整的毫米 DXF 文件');
  const points=[];
  for (const e of entities) {
    if (e.type==='LINE') {
      e.ends=[[e[10],-e[20]],[e[11],-e[21]]];
    } else {
      const point=a=>[e[10]+e[40]*Math.cos(a*Math.PI/180),-e[20]-e[40]*Math.sin(a*Math.PI/180)];
      e.ends=[point(e[50]),point(e[51])];
      const span=(e[51]-e[50]+360)%360;
      for(const a of [0,90,180,270]) if((a-e[50]+360)%360<=span)points.push(point(a));
    }
    points.push(...e.ends);
  }
  const x=points.map(p=>p[0]),y=points.map(p=>p[1]);
  if (!x.every(Number.isFinite) || !y.every(Number.isFinite)) throw Error('DXF 实体坐标无效');
  return {entities,unit:'mm',bounds:[Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)]};
}
