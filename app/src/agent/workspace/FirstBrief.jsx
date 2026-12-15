import {product} from '../../config/product.js';
import {t} from '../../ui/language.js';
import React, {useState} from 'react';

export function FirstBrief({children, Introduction}) {
  const [copied,setCopied] = useState('');
  const example = product.designBrief?.() || t(
    '给春涧绿茶做一个简洁的直插盒，正面标题烫金并击凸，用细线画出水波。给我可编辑工程和未签样校对预览。',
    'Design a simple straight tuck box for Chun Jian green tea. Emboss the title in gold foil on the front and draw the ripples with fine lines. Give me an editable project and a draft proof for review.'
  );
  async function copy() {
    try {
      await navigator.clipboard.writeText(example);
      setCopied(example);
    } catch { setCopied(null); }
  }
  return <section className="first-brief">
    <h2>{t('用 AI 设计','Design with AI')}</h2>
    {Introduction ? <Introduction/> : <p>{t(`在 Codex 对话中启用 ${product.plugin}，粘贴需求并发送。`,`Enable ${product.plugin} in Codex, then paste and send this brief.`)}</p>}
    <blockquote>{example}</blockquote>
    <div className="control-actions">
      <button className="button primary" onClick={copy}>{t('复制整盒需求','Copy design brief')}</button>{children}
    </div>
    {copied===example && <p role="status">{product.briefCopied || t('已复制。切回 Codex 对话，粘贴并发送。','Copied. Paste the brief into Codex and send it.')}</p>}
    {copied===null && <p role="status">{t('浏览器未允许复制，请选中上面的需求并复制。','The browser blocked copying. Select the brief above and copy it manually.')}</p>}
    <p className="muted">{product.briefNote}</p>
  </section>;
}
