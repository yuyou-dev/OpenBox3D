import React, {useEffect, useRef, useState} from 'react';
import {IconMoon, IconSun} from '@tabler/icons-react';

export function ThemeSwitch() {
  const [dark, setDark] = useState(()=>{
    try { return localStorage.getItem('box3d.theme')==='dark'; } catch { return false; }
  });
  useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light';},[dark]);
  const label=dark?'切换浅色界面':'切换深色界面';
  return <button className="icon-button theme-switch" aria-label={label} title={label} onClick={()=>{
    setDark(!dark);
    try { localStorage.setItem('box3d.theme',dark?'light':'dark'); } catch { /* only this page */ }
  }}>{dark?<IconSun size={18}/>:<IconMoon size={18}/>}</button>;
}

const panelNames = {structure:['尺寸','规格'],design:['图层','属性'],three:['材质','折叠与观察']};
export function PanelSwitch({view,panel,setPanel}) {
  const trigger=useRef(null), labels=panelNames[view==='material'?'three':view];
  useEffect(()=>{
    if(!panel || !labels) return;
    const key=e=>{
      if(e.key!=='Escape'||e.defaultPrevented||e.isComposing||document.querySelector('dialog[open], [aria-modal=true]')) return;
      e.preventDefault();
      setPanel('');
      trigger.current?.focus();
    };
    // Draft fields get the first Escape. Collapse before the window's editor shortcuts run.
    document.addEventListener('keydown',key);
    return ()=>document.removeEventListener('keydown',key);
  },[labels,panel,setPanel]);
  if(!labels)return null;
  return <div className="panel-switch" role="group" aria-label="编辑侧栏">
    {labels.map((label,i)=>{
      const side=i?'right':'left';
      return <button key={side} className="button" aria-expanded={side===panel}
        onClick={e=>{trigger.current=e.currentTarget;setPanel(side===panel?'':side)}}>{panel===side?'收起':'打开'}{label}</button>;
    })}
  </div>;
}
