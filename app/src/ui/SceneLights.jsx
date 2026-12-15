import React, {useRef, useState} from 'react';
import {store} from '../state/store.js';
import {storeToRig, rigToStorePatch, normalizeRig, exportSceneJson, importSceneJson, LIGHT_TYPE_NAMES, MAX_LIGHT_INTENSITY} from '../render3d/rig.js';
import {downloadFile} from '../export/download.js';
import {Range, ColorRow, draftKey} from './materialControls.jsx';
import {ToggleRow, btnSt, inputSt} from './widgets.jsx';

function NumberEdit({label, value, onChange, min=-Infinity, max=Infinity}) {
  const [draft,setDraft]=useState(null);
  const commit=()=>{
    if (draft===null) return;
    setDraft(null);
    if (!draft.trim() || !Number.isFinite(Number(draft))) return;
    const n=Math.max(min,Math.min(max,Number(draft)));
    if (n!==value) onChange(n);
  };
  return <label style={{display:'block',fontSize:12,marginTop:6}}>{label}
    <input aria-label={label} inputMode="decimal" style={inputSt} value={draft??value}
      onChange={e=>setDraft(e.target.value)} onBlur={commit}
      onKeyDown={e=>draftKey(e,draft,setDraft)} />
  </label>;
}
function VectorEdit({label, value, onChange, min, axes=['X','Y','Z']}) {
  return <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:5}}>
    {axes.map((axis,i)=><NumberEdit key={axis} label={`${label} ${axis}`} value={value[i]} min={min} onChange={v=>onChange(value.map((x,k)=>k===i?v:x))} />)}
  </div>;
}

export function SceneLights({s}) {
  const [error,setError]=useState(''),fileInput=useRef(null),rig=storeToRig(s);
  const apply=next=>{try{store.set(rigToStorePatch(normalizeRig({...next,id:''})));setError('');}catch(e){setError(e.message);}};
  const change=(id,patch)=>{const current=storeToRig(store.get());apply({...current,lights:current.lights.map(l=>l.id===id?{...l,...patch}:l)});};
  const add=type=>{const current=storeToRig(store.get());apply({...current,lights:[...current.lights,{id:crypto.randomUUID(),type,name:type==='area'?'矩形面光':'精确补光',on:true,intensity:type==='area'?4:1,color:'#fff8ed',position:[200,180,200],target:[0,80,0],roll:0,areaWidth:30,areaHeight:100,shadow:false}]});};
  const {dome}=rig.environment;
  const updateEnv=patch=>apply({...rig,environment:{...rig.environment,...patch}});
  const softboxes=boxes=>updateEnv({dome:{...dome,softboxes:boxes}});
  const cardPosition=(i,v)=>softboxes(dome.softboxes.map((b,k)=>k===i?{...b,azimuth:v}:b));
  const importFile=async e=>{
    const file=e.target.files?.[0],projectId=store.get().projectId;e.target.value='';if(!file)return;
    try{const text=await file.text();if(store.get().projectId!==projectId)throw Error('工程已切换，请在当前工程重新导入场景');const result=importSceneJson(text,storeToRig(store.get()));if(!result.ok)throw Error(result.error);apply(result.rig);}catch(err){setError(err.message);}
  };
  return <details style={{marginTop:12}}><summary>高级灯光</summary>
    <p className="muted">灯光随工程保存。矩形面光可形成局部反光，不产生投影；投影由平行光提供。</p>
    <ColorRow label="背景纸颜色" value={rig.environment.backgroundColor} onChange={backgroundColor=>updateEnv({backgroundColor,background:'color'})}/>
    <Range label="环境旋转" min={-180} max={180} step={1} suffix="°" value={rig.environment.rotation} onChange={rotation=>updateEnv({rotation})}/>
    {rig.environment.source==='procedural' && <details>
      <summary>反射板与黑卡</summary>
      {dome.softboxes.map((box,i)=><div key={i}>
        <Range label={`${box.energy?'柔光板':'黑卡'} ${i+1} 方位`} min={-180} max={180} step={1} suffix="°" value={box.azimuth} onChange={v=>cardPosition(i,v)}/>
        <button style={btnSt} onClick={()=>softboxes(dome.softboxes.filter((_,k)=>k!==i))}>移除第 {i+1} 块</button>
      </div>)}
      <button style={btnSt} disabled={dome.softboxes.length>=16} onClick={()=>softboxes([...dome.softboxes,{w:20,h:74,energy:0,tint:'#000000',azimuth:55,elevation:6,distance:37}])}>加黑卡</button>
      <button style={btnSt} disabled={dome.softboxes.length>=16} onClick={()=>softboxes([...dome.softboxes,{w:8,h:72,energy:6,tint:'#ffffff',azimuth:123,elevation:3,distance:38}])}>加扫光条</button>
    </details>}
    <Range label="环境强度" value={rig.environment.intensity} min={0} max={2} onChange={v=>apply({...storeToRig(store.get()),environment:{...rig.environment,intensity:v}})} />
    <Range label="曝光" value={rig.tone.exposure} min={.6} max={1.8} onChange={v=>apply({...storeToRig(store.get()),tone:{...rig.tone,exposure:v}})} />
    <div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:10}}>
      <button style={btnSt} onClick={()=>add('area')}>添加面光</button>
      <button style={btnSt} onClick={()=>add('directional')}>添加补光</button>
    </div>
    {rig.lights.map(light=><details key={light.id} style={{marginTop:10,borderTop:'1px solid var(--hairline)',paddingTop:8}}>
      <summary>{light.name} · {LIGHT_TYPE_NAMES[light.type]}{light.on?'':' · 已关闭'}</summary>
      <label style={{display:'block',fontSize:11,marginTop:8}}>灯光名称<input aria-label={`${light.name} 名称`} value={light.name} style={inputSt} onChange={e=>change(light.id,{name:e.target.value})} /></label>
      <ToggleRow label={`${light.name} 开启`} on={light.on} onClick={()=>change(light.id,{on:!light.on})} />
      <Range label={`${light.name} 强度`} value={light.intensity} min={0} max={MAX_LIGHT_INTENSITY[light.type]} onChange={v=>change(light.id,{intensity:v})} />
      <ColorRow label={`${light.name} 颜色`} value={light.color} onChange={v=>change(light.id,{color:v,colorLinear:undefined})} />
      {light.colorLinear&&<><p className="muted">当前使用精确线性 RGB；选择色块将切换为普通颜色。</p><VectorEdit label={`${light.name} 线性颜色`} axes={['R','G','B']} value={light.colorLinear} min={0} onChange={v=>change(light.id,{colorLinear:v})} /></>}
      {light.position?<>
        <VectorEdit label={`${light.name} 灯位 mm`} value={light.position} onChange={v=>change(light.id,{position:v})} />
        <VectorEdit label={`${light.name} 目标 mm`} value={light.target} onChange={v=>change(light.id,{target:v})} />
      </>:light.type!=='hemi'&&<>
        <Range label={`${light.name} 方位角`} value={light.azimuth} min={-180} max={180} step={.1} suffix="°" onChange={v=>change(light.id,{azimuth:v})} />
        <Range label={`${light.name} 高度角`} value={light.elevation} min={5} max={90} step={.1} suffix="°" onChange={v=>change(light.id,{elevation:v})} />
        <NumberEdit label={`${light.name} 距离 mm`} value={light.distance} min={50} max={2000} onChange={v=>change(light.id,{distance:v})} />
      </>}
      {light.type==='area'&&<>
        <NumberEdit label={`${light.name} 宽 mm`} value={light.areaWidth} min={1} max={300} onChange={v=>change(light.id,{areaWidth:v})} />
        <NumberEdit label={`${light.name} 高 mm`} value={light.areaHeight} min={1} max={300} onChange={v=>change(light.id,{areaHeight:v})} />
        <NumberEdit label={`${light.name} 滚转角 °`} value={light.roll} min={-180} max={180} onChange={v=>change(light.id,{roll:v})} />
      </>}
      <button style={{...btnSt,marginTop:8}} onClick={()=>{const current=storeToRig(store.get());apply({...current,lights:current.lights.filter(l=>l.id!==light.id)});}}>删除这盏灯</button>
    </details>)}
    <div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:12}}>
      <button style={btnSt} onClick={()=>fileInput.current.click()}>导入场景</button>
      <button style={btnSt} onClick={()=>downloadFile(new Blob([exportSceneJson(storeToRig(store.get()))],{type:'application/json'}),'box3d-scene.json')}>导出场景</button>
      <input ref={fileInput} type="file" accept="application/json,.json" aria-label="导入场景 JSON" hidden onChange={importFile} />
    </div>
    {rig.schemaVersion===3&&<p className="muted">此场景使用新版灯光，旧版软件可能无法还原。</p>}
    {error&&<p role="alert">{error}</p>}
  </details>;
}
