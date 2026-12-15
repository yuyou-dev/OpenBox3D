import {t} from './language.js';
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
  return <section aria-label={t('OpenBox3D 官方交流群','OpenBox3D community')} className="group-invite">
    {available && <img width="180" height="180" src={import.meta.env.BASE_URL+group.name}
      alt={t('OpenBox3D 官方交流群二维码','QR code for the OpenBox3D community')} onError={()=>setFailed(true)} />}
    <div>
      <h3>{t('OpenBox3D 官方交流群','OpenBox3D community')}</h3>
      {available ? <>
        <p>{t('使用微信或企业微信扫码加入。无需入群即可继续设计。','Scan with WeChat or WeCom to join. Membership is optional.')}</p>
        <p className="muted">{t('','Updated ')}{group.updated}{t(' 更新','')}{group.validBefore && <><br/>{t('','Valid before ')}{group.validBefore}{t(' 前有效（台北时间）',' (Taipei time)')}</>}</p>
      </> : <p>{state==='expired'?t('群二维码已到期，等待更新。','The code has expired. '):t('群二维码暂不可用。','The code is unavailable. ')}{t('可以继续使用工作台或在 GitHub 反馈。','Keep editing or leave feedback on GitHub.')}</p>}
      <a className="button" href={issues} target="_blank" rel="noreferrer">{t('反馈问题','Report an issue')}</a>
      <p className="muted">{t('公开反馈前请移除个人资料和客户素材。安全问题请按仓库安全说明私下报告。','Remove personal and client data before posting. Use the private security reporting instructions for sensitive issues.')}</p>
    </div>
  </section>;
}
