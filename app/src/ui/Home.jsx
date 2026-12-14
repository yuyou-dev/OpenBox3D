import React,{useState} from 'react'
import {validateProject} from '../projects/validate.js'
import {readImageFile} from '../design/images.js'
import {blank} from '../projects/projects.js'
import {store,useStore} from '../state/store.js'
import {navigate,attempt,sessionId,save,notify,open} from '../projects/session.js'
import {api} from '../projects/library.js'
import {asset} from '../asset.js'
import {Brand,Copy,Modal,Mode,t,types,title,teaPrompt,dialog} from './common.jsx'
import {community} from '../community.js'
import fingerprints from '../projects/classic.json'

const cases=[
  ['tea',t('Spring Creek','春涧 · 溪山初醒'),t('Green tea  /  Gold foil + emboss','直插茶盒  /  烫金与击凸')],
  ['mist',t('Mist Garden','雾庭 · 晨雾香氛'),t('Fragrance drawer  /  Spot UV','抽屉香氛盒  /  局部 UV')],
  ['cocoa',t('Fold 72%','折线 · 72% 可可'),t('Chocolate sleeve  /  Wraparound','可可套筒  /  跨面色带')]
]
export function Import(){
  return <label className="file">{t('Open file','导入工程')}<input aria-label={t('Open file','导入工程')} type="file" accept=".boxproj,.json" onChange={attempt(async e=>{
    const file=e.target.files[0];e.target.value=''
    if(!file)return
    const doc=validateProject(JSON.parse(await file.text()))
    if(doc.design.layers.some(l=>l.imgSrc?.startsWith('/preset/'))){
      store.set({dialog:'classic',legacy:doc});return
    }
    await open({project:doc})
  })}/></label>
}
async function repair(doc,files){
  const images=new Map()
  for(const file of files){
    if(!Object.hasOwn(fingerprints,file.name))continue
    const sum=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
    const hex=Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('')
    if(hex!==fingerprints[file.name])throw Error(t('Unexpected file','旧版图片不匹配')+' · '+file.name)
    images.set('/preset/'+file.name,(await readImageFile(file)).imgSrc)
  }
  const layers=doc.design.layers.map(l=>images.has(l.imgSrc)?{...l,imgSrc:images.get(l.imgSrc)}:l)
  if(layers.some(l=>l.imgSrc?.startsWith('/preset/')))throw Error(t('Select all referenced originals','请一次选择所有对应原图'))
  await open({project:{...doc,design:{...doc.design,layers}}})
}
export function Home(){
  const {list=[]}=useStore()
  return <div className="home">
    <header><Brand/><span className="credit">Made by SUVA</span><span className="spacer"/><Mode/><button onClick={()=>dialog('help')}>{t('Community','社区')}</button></header>
    <main>
      <div className="row intro"><div><div className="eyebrow">{__LOCAL__?t('Local studio','本机工作台'):t('Live workbench','在线体验')}</div>
        <h1>{t('What are we packing?','今天，为谁做包装？')}</h1></div>
        <div className="row actions"><Import/><button className="primary" onClick={()=>dialog('create')}>＋ {t('New box','新建纸盒')}</button></div>
      </div>
      <div className="showcase">{cases.map(([key,name,note],i)=><button className={'case '+key} key={key} onClick={()=>navigate({example:key})}>
        <img src={asset('/gallery/'+key+'.webp')} alt="" fetchPriority={i?'low':'high'}/>
        <span><strong>{name}</strong><small>{note}</small></span><b>↗</b></button>)}</div>
      <section className="agent-intro">
        <div><div className="eyebrow">{t('Design with an agent','让 Agent 来设计')}</div>
          <h2>{t('Start with a sentence.','从一句话开始。')}</h2>
          <button onClick={()=>dialog('agent')}>{__LOCAL__?t('Connect your agent','连接 Agent'):t('How to install locally','本机安装方法')} ↗</button></div>
        <div><p>{teaPrompt}</p><div className="row"><Copy text={teaPrompt}/><small>{t('Paste in your connected agent chat.','粘贴到已连接的 Agent 对话中。')}</small></div></div>
      </section>
      <section><h2>{t('Your projects','继续编辑')} <small>{list.length}</small></h2>
        <p className="fine">{__LOCAL__?t('Stored on this computer. Download a file to take it with you.','存放在本机。下载工程文件即可带走。'):t('Stored in this browser only. Download a backup before clearing site data.','仅保存在此浏览器。清除站点数据前请下载工程备份。')}</p>
        <div className="cards">{list.map(row=><button key={row.id} onClick={()=>navigate({id:row.id})}>
          <small>{row.box?.tpl.toUpperCase()} · {row.box&&[row.box.L,row.box.W,row.box.H].join(' × ')} mm</small>
          <strong>{row.name}</strong><small>{row.id.slice(0,8)} / {row.revision?.slice(0,8)} · {row.updatedAt?.slice(0,16).replace('T',' ')} UTC</small>
        </button>)}</div>
      </section>
      <footer><span>OpenBox3D · 1.0.0-rc.1 · Source Available</span><button onClick={()=>dialog('help')}>{t('Help & feedback','帮助与反馈')}</button></footer>
    </main>
  </div>
}
function New(){
  const [tpl,set]=useState('ste'),[filter,search]=useState('')
  const ids=Object.keys(types).filter(id=>[id,types[id],title(id)].join(' ').toLowerCase().includes(filter.toLowerCase()))
  const choice=ids.includes(tpl)?tpl:ids[0]
  return <Modal name={t('New box','新建纸盒')}><form onSubmit={e=>{
    e.preventDefault()
    if(choice)navigate({project:blank(e.target.elements.project.value.trim()||title(choice),{tpl:choice,...(['drawer','mailer','lidbase','sleeve'].includes(choice)?{L:132,W:82,H:32}:{}),...(choice==='hex'?{W:34}:{})}),view:'structure'})
  }}>
    <label>{t('Name','工程名')}<input name="project" maxLength={60} placeholder={title(choice)}/></label>
    <label>{t('Find a box','搜索盒型')}<input type="search" value={filter} onChange={e=>search(e.target.value)}/></label>
    <div className="grid2">{ids.map(id=><button key={id} type="button" aria-pressed={choice===id} onClick={()=>set(id)}>{title(id)}</button>)}</div>
    {choice?<p>{['drawer','lidbase','sleeve','mailer'].includes(choice)?'132 × 82 × 32':choice==='hex'?'34 × 120':choice==='cyl'?'Ø 80 × 120':'80 × 40 × 120'} mm · {t('Adjust dimensions in Structure','可在结构页调整尺寸')}</p>:<p>{t('No matches. Try a different style.','没有符合的盒型，请换一个关键词。')}</p>}
    <button className="primary" disabled={!choice}>{t('Create','创建')}</button>
  </form></Modal>
}
export function Dialogs(){
  const s=useStore()
  const [broken,setBroken]=useState(false)
  if(s.dialog==='create')return <New/>
  if(s.dialog==='classic')return <Modal name="Classic">
    <p>{t('The old sample references files outside this project. Select its original PNG files from Classic public/preset to embed verified copies.','旧示例引用工程外的图片。请多选 Classic 的 public/preset 原始 PNG，将校验过的图片嵌入副本。')}</p>
    <label className="file">{t('Select original PNGs','选择全部原图')}<input multiple type="file" accept="image/png" onChange={async e=>{
      try{await repair(s.legacy,Array.from(e.target.files))}catch(err){notify(err);e.target.value=''}
    }}/></label>
    <button onClick={()=>navigate({project:s.legacy})}>{t('Open with missing images','保留缺图打开')}</button><p role="alert">{s.notice}</p>
  </Modal>
  if(s.dialog==='help')return <Modal name={t('Help & community','帮助与社区')}>
    <Mode/>
    {s.original&&<section className="help-actions">
      <p>{s.id?s.id+' / '+s.revision:t('Read-only example. Editing creates your own project.','只读示例，首次编辑会创建个人工程。')}</p>
      <button onClick={attempt(async()=>{await save(!!s.id);dialog(null)})}>{t('Save copy','另存副本')}</button>
      {s.id&&<button onClick={()=>navigate({id:s.id,previous:true})}>{t('Previous as copy','上版副本')}</button>}
      <p role="alert">{s.notice}</p>
    </section>}
    <p>{t('Pick a sample. Select a layer in 3D or Artwork, edit the source text, then download a .boxproj. Use ⌘/Ctrl Z to undo.','打开案例，在三维或图稿中选中图层，编辑原稿文字，下载 .boxproj。⌘/Ctrl Z 可撤销。')}</p>
    <p>{t('Review drafts only. Confirm dimensions, tolerances, stock and separations with a printer.','仅供评审。尺寸、容差、材料及分版需交印厂核对。')}</p>
    <h3>{t('WeCom group','企业微信技术交流群')}</h3>
    {community.enabled&&!broken?<img className="qr" src={asset('/community.png')} alt="WeCom" onError={()=>setBroken(true)}/>:<p>{t('QR code pending','二维码待提供，暂未开放扫码')}</p>}
    <a target="_blank" rel="noreferrer" href="https://github.com/yuyou-dev/OpenBox3D/issues">GitHub Issues ↗</a>
    <p>OpenBox3D · Made by SUVA · {t('Candidate, terms under review','候选版，授权条款待审')}</p>
  </Modal>
  if(s.dialog==='agent')return <Modal name={t('Design with an agent','用 Agent 设计')}>
    <p>{t('Use the local candidate checkout. In the repository root run the following, keeping the server open. Run the second line in another terminal there.','使用本地候选源码。在仓库根目录运行第一行并保持服务开启。另开终端在同一目录运行第二行。')}</p>
    <pre>npm ci &amp;&amp; npm run build &amp;&amp; npm start{'\n'}npm run plugin:install &amp;&amp; npm run plugin:check</pre>
    <p>{t('Start a new Codex task. Open the local URL, verify the connection and send this message in chat. The selected host may process your prompts and design data.','新建 Codex 任务，打开本机地址并核对连接。在对话里发送下方需求。所选宿主可能会处理提示词和设计数据。')}</p>
    <blockquote>{teaPrompt}</blockquote><Copy text={teaPrompt}/>
    {__LOCAL__?<div><h3>{t('This tab','当前工作台')}</h3><p>{sessionId}</p><p>{s.bindingId||s.connectionError||t('Not bound yet','尚未绑定')}</p>
      {s.example&&<button onClick={attempt(async()=>{await save();dialog(null)})}>{t('Save editable copy to bind','保存副本以绑定')}</button>}
      {s.bindingId&&<button onClick={attempt(async()=>{await api('agent/sessions/'+sessionId+'/binding',null,'DELETE');store.set({bindingId:null})})}>{t('Disconnect','解除绑定')}</button>}
      {s.change&&<pre>{JSON.stringify(s.change,null,2)}</pre>}</div>:<p>{t('Live is manual only. Download your project and import it in the local app to connect.','Live 仅手动操作。下载工程后导入本机版即可连接。')}</p>}
    <p>{s.notice}</p>
  </Modal>
  return null
}
