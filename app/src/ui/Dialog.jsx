import {t} from './language.js';
import React, { useEffect, useRef } from 'react';
import { IconX } from '@tabler/icons-react';
export function Dialog({ title, children, footer, onClose, wide = false }) {
  const ref = useRef(null);
  useEffect(() => { const previous = document.activeElement; const dialog = ref.current; dialog.showModal(); dialog.querySelector('[data-focus]')?.focus(); return () => { dialog.close(); previous?.focus(); }; }, []);
  return <dialog ref={ref} className={`dialog${wide ? ' dialog-wide' : ''}`} aria-label={title} onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><h2>{title}</h2><button className="icon-button" aria-label={t('关闭','Close ') + title} onClick={onClose}><IconX size={18} /></button></header>
    <div className="dialog-content">{children}</div>{footer && <footer>{footer}</footer>}
  </dialog>;
}
