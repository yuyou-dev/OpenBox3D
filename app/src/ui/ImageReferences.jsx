import {t} from './language.js';
import React, { useEffect, useRef, useState } from 'react';
import { isDataImage } from '../assets/assets.js';
import { store } from '../state/store.js';
import { projectContentKey } from '../projects/projects.js';
import { MAX_REFERENCES, imageReferences, referenceRoles, referenceRolesEn } from '../design/references.js';
import { artworkTypes, artworkThumbnail, readArtworkFile, sameArtworkContext } from '../design/ai.js';
import { inputSt, selectSt } from './widgets.jsx';

export function artworkContext(source) {
  const state = store.get();
  return {projectId:state.projectId,key:projectContentKey(state),source};
}

export function currentArtwork(context) {
  const state = store.get();
  return sameArtworkContext(context,state,projectContentKey(state));
}

// Capture the project before opening the native chooser. A page may receive a
// new revision even while the user is still choosing a file.
export function ArtworkPicker({label,disabled,onFiles,source,multiple=false,inputRef}) {
  const picker=useRef(null), context=useRef(null);
  const input=inputRef || picker;
  return <>
    <input type="file" aria-label={label} ref={input} hidden disabled={disabled} accept={artworkTypes} multiple={multiple}
      onClick={()=>{ context.current=artworkContext(source); }}
      onChange={e=>{
        const files=Array.from(e.target.files || []);
        e.target.value='';
        const start=context.current || artworkContext(source);
        context.current=null;
        if (files.length) onFiles(files,start);
      }}/>
    <button type="button" className="button full-width" disabled={disabled} onClick={()=>input.current.click()}>{label}</button>
  </>;
}

export function PromptCopy({text,label='复制提示词'}) {
  const [copied,setCopied]=useState(''), [manual,setManual]=useState(false);
  const field=useRef(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text); setManual(false);
    } catch {
      if (!field.current) return;
      setManual(true);
      field.current.parentElement.open=true;
      field.current.focus();
      field.current.select();
    }
  }
  return <div style={{margin:'7px 0'}}>
    <button className="button primary full-width" type="button" onClick={copy} disabled={!text}>{label}</button>
    {text && <details style={{fontSize:12,marginTop:5}}>
      <summary style={{cursor:'pointer'}}>{copied===text?t('已复制文字 · 查看内容','Copied · View text'):t('查看完整提示词','Read the full prompt')}</summary>
      <textarea ref={field} readOnly aria-label={label+t('内容',' content')} value={text} rows={5} style={{...inputSt,fontFamily:'inherit',lineHeight:1.5}}/>
    </details>}
    {manual && <p role="status">{t('浏览器未允许自动复制。请选中上方文字手动复制。','Copy was blocked. Select the text above and copy it manually.')}</p>}
  </div>;
}

export function ImageReferences({ images, onChange, disabled }) {
  const [busy,setBusy]=useState(false), [error,setError]=useState('');
  const alive=useRef(true);
  useEffect(()=>{ alive.current=true; return ()=>{ alive.current=false; }; },[]);
  async function append(files,context) {
    if (images.length+files.length>MAX_REFERENCES) { setError('最多 4 张参考图。'); return; }
    setBusy(true);
    setError('');
    try {
      const next=[...images];
      for (const file of files) {
        const {img}=await readArtworkFile(file);
        if (!alive.current) return;
        if (!currentArtwork(context)) throw Error('工程已改变，请重新选择参考图。');
        next.push({id:crypto.randomUUID(),source:artworkThumbnail(img,192),bytes:file.size,pixels:img.naturalWidth*img.naturalHeight,
          role:next.length?'style':'target',purpose:''});
        imageReferences({images:next});
      }
      onChange(next);
    } catch(e) { if (alive.current) setError(e.message); }
    finally { if (alive.current) setBusy(false); }
  }
  const update=(item,patch)=>onChange(images.map(x=>x===item?{...x,...patch}:x));
  return <details style={{fontSize:12,marginBottom:9}}>
    <summary style={{cursor:'pointer'}}>{t('参考素材 · ','References · ')}{images.length} / {MAX_REFERENCES}</summary>
    <fieldset disabled={disabled || busy} style={{margin:0,padding:'8px 0',border:0,minWidth:0}}>
      <p className="muted">{t('仅复制角色和用途。请自行决定是否在对话中附图。','Only roles and purposes are copied. Attach images yourself if desired.')}</p>
      <ArtworkPicker label={busy?t('检查图片中…','Checking images…'):t('添加参考图片','Add reference images')} multiple disabled={busy || images.length>=MAX_REFERENCES} onFiles={append}/>
      {images.map((r,i) => <div key={r.id} style={{display:'grid',gridTemplateColumns:'48px minmax(0,1fr) auto',gap:5,marginTop:8,alignItems:'center'}}>
        <img src={isDataImage(r.source)?r.source:undefined} alt={t('参考图 ','Reference ')+(i+1)} width="48" height="48" style={{objectFit:'contain'}}/>
        <select aria-label={t(`参考图 ${i+1} 角色`,`Reference ${i+1} role`)} disabled={i===0} value={r.role} style={selectSt} onChange={e=>update(r,{role:e.target.value})}>
          {Object.entries(referenceRoles).filter(([id])=>(id==='target')===(i===0)).map(([id,name])=><option key={id} value={id}>{t(name,referenceRolesEn[id])}</option>)}
        </select>
        <button type="button" className="button quiet" onClick={()=>{
          const next=images.filter(x=>x!==r);
          if(next.length) next[0]={...next[0],role:'target'};
          onChange(next);
        }}>{t('移除','Remove')}</button>
        <input aria-label={t(`参考图 ${i+1} 用途`,`Reference ${i+1} purpose`)} placeholder={t('希望保留哪些细节？','Which details should stay?')} maxLength={500}
          style={{...inputSt,gridColumn:'1/-1',fontFamily:'inherit'}} value={r.purpose || ''} onChange={e=>update(r,{purpose:e.target.value})}/>
      </div>)}
      {error && <p role="alert" style={{color:'var(--danger)'}}>{error}</p>}
    </fieldset>
  </details>;
}
