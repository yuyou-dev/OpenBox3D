import {product} from '../../config/product.js';
import React, {useState} from 'react';

export function FirstBrief({children, Introduction}) {
  const [message,setMessage] = useState('');
  const example = '给春涧绿茶做一个简洁的直插盒，正面标题烫金并击凸，用细线画出水波。给我可编辑工程和未签样校对预览。';
  async function copy() {
    try {
      await navigator.clipboard.writeText(example);
      setMessage(product.briefCopied || '已复制。切回 Codex 对话，粘贴并发送。');
    } catch { setMessage('浏览器未允许复制，请选中上面的需求并复制。'); }
  }
  return <section className="first-brief">
    <h2>用 AI 设计</h2>
    {Introduction ? <Introduction/> : <p>在 Codex 对话中启用 {product.plugin}，粘贴需求并发送。</p>}
    <blockquote>{example}</blockquote>
    <div className="control-actions">
      <button className="button primary" onClick={copy}>复制整盒需求</button>{children}
    </div>
    {message && <p role="status">{message}</p>}
    <p className="muted">对话与生成平面素材需要联网。{product.briefNote}</p>
  </section>;
}
