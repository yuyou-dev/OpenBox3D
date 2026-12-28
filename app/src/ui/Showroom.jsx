import {assortmentOf} from '../catalog/assortment.js';
import React,{useEffect,useState,useRef} from 'react';
import {projectStateOf} from '../projects/projects.js';
import {manufacturingMaterialOf} from '../manufacturing/materialProfile.js';
import {BoxEngine} from '../render3d/engine.js';
import {previewPropsOf} from '../render3d/previewProps.js';
import {boxPreviewContextOf} from '../render3d/previewContext.js';
import {PHOTO_FRAMES} from '../render3d/photoFrame.js';
import {setProductView} from '../render3d/productCamera.js';
import {CyclesButton} from './CyclesButton.jsx';
import './showroom.css';

async function getDisplay(url,options) {
  const res=await fetch(url,options),value=await res.json();
  if (!res.ok)throw Error(value.error);
  return value;
}
async function propsOf(project,recipe,opening) {
  const state=await projectStateOf(project);
  if(state.layers.some(l=>l.visible !== false && l.imgSrc && !l.img))throw Error('有图层未能解码，请检查素材引用');
  const material=manufacturingMaterialOf(state);
  return previewPropsOf({...state,fold:recipe.fold??100,opening,spin:false,naturalMotion:false,check:'art'},material,boxPreviewContextOf(state,material));
}

const shots={shelf:'货架正视',angle:'转角',hero:'主图',back:'背面',overhead:'俯视',fit:'适配画面'};
export default function Showroom({id}) {
  const host=useRef(null),renderer=useRef(null);
  const [photo,setPhoto]=useState('');
  const [display,setDisplay]=useState(),[view,setView]=useState('');
  const [status,setStatus]=useState('正在核对版本…'),[error,setError]=useState('');
  const [saved,setSaved]=useState(null),[saving,setSaving]=useState(false);
  const url='/api/agent-previews/'+id;
  async function capture(name='camera') {
    const engine=renderer.current;
    await engine.settleDisplay();
    if(engine._disposed)return;
    const body=await new Promise(resolve=>engine.renderer.domElement.toBlob(resolve));
    const {file,width,height}=await getDisplay(`${url}/${name}-${Date.now()}.png`,{method:'POST',body});
    setSaved({file,width,height});
  }
  useEffect(()=>{
    let cancelled=false;
    async function prepare() {
      const data=await getDisplay(url);
      if(cancelled)return;
      setDisplay(data);setPhoto(data.photo);
      const {projects,recipe}=data;
      setStatus('正在制作纸面与工艺…');
      const props=await Promise.all(projects.map((p,i)=>propsOf({...p,scene:data.scene},recipe,recipe.items[i].opening)));
      if(cancelled)return;
      await new Promise((resolve,reject)=>{
        renderer.current=new BoxEngine(host.current,{...props[0],photoFrame:PHOTO_FRAMES[recipe.aspect],shadowSamples:3,interactive:true,onPreviewReady:resolve,
          onPreviewError:e=>{setError(e.message);reject(e);}});
      });
      const engine=renderer.current;
      await engine._pendingSheet;
      if(cancelled)return;
      await engine.arrangeCartons(props.slice(1),recipe.gapMm??5);
      if(cancelled)return;
      const name=recipe.view||'shelf';
      setProductView(engine,name);setView(name);
      setStatus('正在核对纹理与柔影…');
      await capture(typeof name==='string'?name:'camera');
      if(cancelled)return;
      setStatus('');
    }
    prepare().catch(e=>{if(!cancelled)setError(e.message);});
    return ()=>{cancelled=true;renderer.current?.dispose();};
  },[url]);
  useEffect(()=>{
    if(!view || status || error || renderer.current.props.photoFrame)return;
    const [w,h]=[host.current.clientWidth,host.current.clientHeight];
    let previous=w+'/'+h;
    const observer=new ResizeObserver(()=>{
      const engine=renderer.current;
      const size=engine.el.clientWidth+'/'+engine.el.clientHeight;
      if(previous!==size)setProductView(engine,view);
      previous=size;
    });
    observer.observe(host.current);
    return ()=>observer.disconnect();
  },[view,status,error]);
  const aspect=display?.recipe.aspect,frame=PHOTO_FRAMES[aspect];
  const ratio=frame && frame[0]/frame[1];
  const custom=display?.recipe.view;
  const presets=Object.entries(shots);
  if(typeof custom==='object')presets.unshift([custom,'指定机位']);
  const busy=!!status||!!error;
  return <main className="product-display">
    <header>
      <strong>SUVA <span>/</span> 系列陈列</strong>
      <div className="segmented" role="group" aria-label="陈列视角">{presets.map(([key,label])=>
        <button key={label} disabled={busy||saving} aria-pressed={view===key} onClick={()=>{setProductView(renderer.current,key);setView(key);}}>{label}</button>)}</div>
      <div className="display-shutter">
      {!busy && <CyclesButton engineRef={renderer} disabled={saving} automatic={display.recipe.render==='cycles'&&!photo} onSave={async body=>{
        const {file}=await getDisplay(`${url}/cycles-${Date.now()}.png`,{method:'POST',body});
        setPhoto(file);
      }} />}
      <button className="button primary" disabled={busy||saving} onClick={()=>{
        setSaving(true);
        capture().catch(e=>setError(e.message)).finally(()=>setSaving(false));
      }}>{saving?'正在保存…':'保存当前画面'}</button>
      </div>
    </header>
    <section aria-label="交互式陈列" className="display-stage">
      <div ref={host} className="display-viewport" style={ratio && {aspectRatio:ratio,width:`min(100cqw, ${100*ratio}cqh)`}}
        data-aspect={aspect} onWheel={()=>setView('')} onPointerMove={e=>{if(e.buttons && view)setView('');}}/>
      {busy && <div className="display-state" role={error?'alert':'status'}>{error||status}</div>}
    </section>
    <footer>
      <div className="display-items">{display?.projects.map((p,i)=>{
        const ref=display.recipe.items[i],size=display.sizes[i];
        const name=<><b>{p.meta.name}{ref.opening!=null&&` · ${assortmentOf(p.box.tpl).opening.label} ${ref.opening}%`}</b><span>{size.proofOnly&&'仅供校对 · 禁止投产 · '}{size.label} · {ref.planId?'未应用草稿':ref.revision.slice(0,8)}</span></>;
        return ref.planId ? <div key={i}>{name}</div> : <a href={`/?project=${ref.id}&view=three`} key={i}>{name}</a>;
      })}</div>
      <div className="display-shutter">
      {photo && <a className="display-save" href={url+'/'+photo} download>Cycles · PNG ↓</a>}
      {saved && <a className="display-save" href={url+'/'+saved.file} download>上次保存 · {aspect||'PNG'} · {saved.width} × {saved.height} ↓</a>}
      </div>
    </footer>
  </main>;
}
