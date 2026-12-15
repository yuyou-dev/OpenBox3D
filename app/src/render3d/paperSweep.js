// A continuous paper cyclorama. Texture coordinates follow the arclength
// from the back wall to the floor, so a band never breaks at the cove.
import * as T from 'three';

export function paperSweep(color,light='morning') {
  const c=document.createElement('canvas');
  c.width=c.height=1536;
  const ctx=c.getContext('2d');
  ctx.fillStyle=color;ctx.fillRect(0,0,c.width,c.height);
  const wash=(endpoints,stops)=>{
    const gradient=ctx.createLinearGradient(...endpoints);
    for(const [t,tint] of stops)gradient.addColorStop(t,tint);
    ctx.fillStyle=gradient;ctx.fillRect(0,0,c.width,c.height);
  };
  if(light==='rain'){
    // A cool strip of skylight runs from the wall onto the table.
    wash([0,0,0,c.height],[[0,'#08182bed'],[.32,'#29435285'],[.55,'#b1dad438'],[.7,'#83bbb421'],[1,'#112433d9']]);
    wash([532,1092,1024,912],[[0,'#07172dd0'],[.18,'#091c32ad'],[.26,'#2742514f'],
      [.31,'#c9fef14d'],[.34,'#1b384841'],[.42,'#defefe76'],[.69,'#abdce700'],
      [.77,'#102739ba'],[.86,'#15394a78'],[1,'#072033bf']]);
  } else {
    // Cooler corners, a broad illuminated table and a narrow soft-edged mullion.
    wash([0,0,0,c.height],[[0,'#1f333af2'],[.33,'#2435378f'],[.54,'#fff1c500'],[1,'#3944529f']]);
    wash([435,870,1100,1090],[[0,'#15262de3'],[.21,'#18363391'],[.31,'#364e4c6b'],
      [.37,'#ffefc636'],[.46,'#ffecbe40'],[.483,'#43463432'],[.52,'#ffedcd40'],
      [.65,'#fff8ec20'],[.81,'#224041a1'],[1,'#172932cd']]);
  }

  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshStandardMaterial({map,roughness:.93});
  const vertices=[],uv=[],index=[],path=[[620,0],[ -165,0 ]];
  for(let i=1;i<=32;i++){
    const a=i*Math.PI/64;
    path.push([-165-110*Math.sin(a),110*(1-Math.cos(a))]);
  }
  path.push([-275,640]);
  const length=785+55*Math.PI+530;
  let s=0;
  path.forEach(([z,y],i)=>{
    if(i)s+=Math.hypot(z-path[i-1][0],y-path[i-1][1]);
    // Centre the bright pool at the product, clamping outlying texels.
    for(const side of [-1,1]){
      vertices.push(side*1050,y,z);
      uv.push(.5+side*1.45,.38+(s-620)*1.25/length);
    }
    const n=2*i;
    if(i)index.push(n-2,n-1,n,n-1,n+1,n);
  });
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Paper cyclorama';
  mesh.userData.sweep=true;
  mesh.userData.dispose=()=>{map.dispose();geometry.dispose();material.dispose();};
  return mesh;
}
