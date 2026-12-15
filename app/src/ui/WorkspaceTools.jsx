import {t} from './language.js';
import React, {useEffect, useRef, useState} from 'react';
import {IconMoon, IconSun} from '@tabler/icons-react';

export function ThemeSwitch() {
  const [dark, setDark] = useState(()=>{
    try { return localStorage.getItem('box3d.theme')==='dark'; } catch { return false; }
  });
  useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light';},[dark]);
  const label=dark?t('切换浅色界面','Light theme'):t('切换深色界面','Dark theme');
  return <button className="icon-button theme-switch" aria-label={label} title={label} onClick={()=>{
    setDark(!dark);
    try { localStorage.setItem('box3d.theme',dark?'light':'dark'); } catch { /* only this page */ }
  }}>{dark?<IconSun size={18}/>:<IconMoon size={18}/>}</button>;
}

const panelNames = {structure:['尺寸','规格'],design:['图层','属性'],three:['材质','折叠与观察']};
const enPanelNames = {structure:['dimensions','specs'],design:['layers','properties'],three:['materials','fold controls']};
export function PanelSwitch({view,panel,setPanel}) {
  const trigger=useRef(null), labels=t(panelNames,enPanelNames)[view==='material'?'three':view];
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
  return <div className="panel-switch" role="group" aria-label={t('编辑侧栏','Editor panels')}>
    {labels.map((label,i)=>{
      const side=i?'right':'left';
      return <button key={side} className="button" aria-expanded={side===panel}
        onClick={e=>{trigger.current=e.currentTarget;setPanel(side===panel?'':side)}}>{panel===side?t('收起','Hide '):t('打开','Open ')}{label}</button>;
    })}
  </div>;
}
