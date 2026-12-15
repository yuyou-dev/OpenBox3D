import './edition.css';
import React, {useEffect, useState} from 'react';
import {groupState, startOfDay} from '../config/community.js';

const group = __OPENBOX3D_GROUP__;
const issues = 'https://github.com/yuyou-dev/OpenBox3D/issues/new/choose';

export function GroupInvite() {
  const [state,setState] = useState(() => groupState(group));
  const [failed,setFailed] = useState(false);
  useEffect(()=>{
    if (state !== 'active' || !group.validBefore) return;
    const update = () => setState(groupState(group));
    let timer;
    function schedule() {
      const delay = startOfDay(group.validBefore)-Date.now();
      if (delay <= 0) update();
      else timer = setTimeout(schedule, Math.min(2147483647,delay+5));
    }
    schedule();
    document.addEventListener('visibilitychange',update);
    return () => {clearTimeout(timer);document.removeEventListener('visibilitychange',update);};
  },[state]);
  const available = state==='active' && group.state==='active' && group.name && !failed;
  return <section aria-label="OpenBox3D 官方交流群" className="group-invite">
    {available && <img width="180" height="180" src={import.meta.env.BASE_URL+group.name}
      alt="OpenBox3D 官方交流群二维码" onError={()=>setFailed(true)} />}
    <div>
      <h3>OpenBox3D 官方交流群</h3>
      {available ? <>
        <p>使用微信或企业微信扫码加入。无需入群即可使用全部本机设计功能。</p>
        <p className="muted">{group.updated} 更新{group.validBefore && <><br/>{group.validBefore} 前有效（台北时间）</>}</p>
      </> : <p>{state==='expired'?'群二维码已到期，等待更新。':'群二维码暂不可用。'}可以继续使用工作台或在 GitHub 反馈。</p>}
      <a className="button" href={issues} target="_blank" rel="noreferrer">反馈问题</a>
      <p className="muted">公开反馈前请移除个人资料和客户素材。安全问题请按仓库安全说明私下报告。</p>
    </div>
  </section>;
}
